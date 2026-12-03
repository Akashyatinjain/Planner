import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { optionalSafeExternalUrlSchema } from "@/server/security/url-validator";
import { majorToMinor, normalizeBigInt } from "@/server/repositories/base";
import { mutateItinerary } from "@/lib/itinerary-helpers";
import { calendarDateSchema, MAX_BUDGET_MAJOR } from "@/schemas/trip.schema";
import { NotFoundError } from "@/lib/errors";
import { recordAuditLog } from "@/lib/audit";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

const stayCreateSchema = z.object({
  name: z.string().trim().min(2).max(160),
  address: z.string().trim().max(250).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  checkInDate: calendarDateSchema,
  checkOutDate: calendarDateSchema,
  roomsRequired: z.coerce.number().int().min(1).max(20).optional().default(1),
  nightlyRate: z.coerce.number().finite().nonnegative().max(MAX_BUDGET_MAJOR).default(0),
  roomType: z.string().max(80).nullable().optional(),
  bookingUrl: optionalSafeExternalUrlSchema,
  isConfirmed: z.boolean().optional().default(false),
  notes: z.string().max(1000).nullable().optional(),
}).refine(({ checkInDate, checkOutDate }) => checkOutDate > checkInDate, {
  message: "Check-out must be after check-in.",
  path: ["checkOutDate"],
});

const stayPatchSchema = z.object({
  id: z.string().min(1),
  isConfirmed: z.boolean().optional(),
  nightlyRate: z.coerce.number().finite().nonnegative().max(MAX_BUDGET_MAJOR).optional(),
  roomsRequired: z.coerce.number().int().min(1).max(20).optional(),
  notes: z.string().max(1000).nullable().optional(),
});

function serializeStay(s) {
  return {
    ...s,
    nightlyRateMinor: normalizeBigInt(s.nightlyRateMinor),
    totalCostMinor: normalizeBigInt(s.totalCostMinor),
    nightlyRate: normalizeBigInt(s.nightlyRateMinor) / 100,
    totalCost: normalizeBigInt(s.totalCostMinor) / 100,
  };
}

export async function GET(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "VIEWER");
    const stays = await prisma.accommodation.findMany({
      where: { tripId },
      orderBy: { checkInDate: "asc" },
    });
    return apiV1Success({ stays: stays.map(serializeStay) }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/trips/[tripId]/stays" });
  }
}

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const { tripId } = await params;
    const { user, trip } = await requireTripAccess(tripId, "EDITOR");
    const body = await readV1Json(request);
    const input = stayCreateSchema.parse(body);

    const checkIn = new Date(input.checkInDate);
    const checkOut = new Date(input.checkOutDate);
    const nights = (checkOut.getTime() - checkIn.getTime()) / 86_400_000;
    const nightlyRateMinor = majorToMinor(input.nightlyRate);
    const totalCostMinor = BigInt(nightlyRateMinor) * BigInt(nights) * BigInt(input.roomsRequired);

    const stay = await mutateItinerary(tripId, (tx) => tx.accommodation.create({
      data: {
        tripId,
        name: input.name,
        address: input.address || null,
        latitude: input.latitude ?? trip.destinationLat ?? null,
        longitude: input.longitude ?? trip.destinationLng ?? null,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        nights,
        roomsRequired: input.roomsRequired,
        nightlyRateMinor: BigInt(nightlyRateMinor),
        totalCostMinor,
        currency: trip.currency,
        roomType: input.roomType || trip.travelStyle,
        bookingUrl: input.bookingUrl || null,
        sourceProvider: "MANUAL",
        verificationStatus: "ESTIMATED",
        isConfirmed: input.isConfirmed,
        notes: input.notes || null,
      },
    }));

    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "STAY_ADDED",
      entityType: "Accommodation",
      entityId: stay.id,
      details: { name: stay.name, nights },
    });

    return apiV1Success({ stay: serializeStay(stay) }, { status: 201, requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "POST /api/v1/trips/[tripId]/stays" });
  }
}

export async function PATCH(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const { tripId } = await params;
    await requireTripAccess(tripId, "EDITOR");
    const body = await readV1Json(request);
    const input = stayPatchSchema.parse(body);

    const stay = await mutateItinerary(tripId, async (tx) => {
      const existing = await tx.accommodation.findFirst({ where: { id: input.id, tripId } });
      if (!existing) throw new NotFoundError("Stay record not found.");

      const roomsRequired = input.roomsRequired ?? existing.roomsRequired;
      const nightlyRateMinor = input.nightlyRate === undefined
        ? existing.nightlyRateMinor
        : BigInt(majorToMinor(input.nightlyRate));
      return tx.accommodation.update({
        where: { id: existing.id, tripId },
        data: {
          roomsRequired,
          nightlyRateMinor,
          totalCostMinor: nightlyRateMinor * BigInt(existing.nights) * BigInt(roomsRequired),
          isConfirmed: input.isConfirmed,
          notes: input.notes,
        },
      });
    });

    return apiV1Success({ stay: serializeStay(stay) }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "PATCH /api/v1/trips/[tripId]/stays" });
  }
}

export async function DELETE(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const { tripId } = await params;
    await requireTripAccess(tripId, "EDITOR");
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) throw new NotFoundError("Stay id required.");
    await mutateItinerary(tripId, async (tx) => {
      const { count } = await tx.accommodation.deleteMany({ where: { id, tripId } });
      if (!count) throw new NotFoundError("Stay record not found.");
    });
    return apiV1Success({ deleted: true }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "DELETE /api/v1/trips/[tripId]/stays" });
  }
}
