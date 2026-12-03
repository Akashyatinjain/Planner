import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { optionalSafeExternalUrlSchema } from "@/server/security/url-validator";
import { majorToMinor, normalizeBigInt } from "@/server/repositories/base";
import { mutateItinerary } from "@/lib/itinerary-helpers";
import { MAX_BUDGET_MAJOR } from "@/schemas/trip.schema";
import { NotFoundError } from "@/lib/errors";
import { recordAuditLog } from "@/lib/audit";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

const transportCreateSchema = z.object({
  legType: z.enum(["OUTBOUND", "LOCAL", "RETURN"]).default("OUTBOUND"),
  mode: z.string().trim().min(2).max(40).default("TRAIN"),
  carrierName: z.string().trim().max(100).nullable().optional(),
  serviceNumber: z.string().trim().max(60).nullable().optional(),
  originName: z.string().trim().min(2).max(120),
  destinationName: z.string().trim().min(2).max(120),
  departAtUtc: z.string().datetime({ offset: true }).nullable().optional(),
  arriveAtUtc: z.string().datetime({ offset: true }).nullable().optional(),
  isOvernight: z.boolean().optional().default(false),
  estimatedFare: z.coerce.number().finite().nonnegative().max(MAX_BUDGET_MAJOR).default(0),
  isPerPerson: z.boolean().optional().default(true),
  bookingUrl: optionalSafeExternalUrlSchema,
  isConfirmed: z.boolean().optional().default(false),
  notes: z.string().max(1000).nullable().optional(),
}).refine(({ departAtUtc, arriveAtUtc }) => !departAtUtc || !arriveAtUtc || Date.parse(arriveAtUtc) > Date.parse(departAtUtc), {
  message: "Arrival must be after departure.",
  path: ["arriveAtUtc"],
});

function serializeSegment(seg) {
  const minor = normalizeBigInt(seg.estimatedFareMinor);
  return {
    ...seg,
    estimatedFareMinor: minor,
    estimatedFare: minor / 100,
  };
}

export async function GET(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "VIEWER");
    const segments = await prisma.transportSegment.findMany({
      where: { tripId },
      orderBy: { createdAt: "asc" },
    });
    return apiV1Success({ segments: segments.map(serializeSegment) }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/trips/[tripId]/transport" });
  }
}

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const { tripId } = await params;
    const { user, trip } = await requireTripAccess(tripId, "EDITOR");
    const body = await readV1Json(request);
    const input = transportCreateSchema.parse(body);

    const segment = await mutateItinerary(tripId, (tx) => tx.transportSegment.create({
      data: {
        tripId,
        legType: input.legType,
        mode: input.mode,
        carrierName: input.carrierName || null,
        serviceNumber: input.serviceNumber || null,
        originName: input.originName,
        destinationName: input.destinationName,
        departAtUtc: input.departAtUtc ? new Date(input.departAtUtc) : null,
        arriveAtUtc: input.arriveAtUtc ? new Date(input.arriveAtUtc) : null,
        timezone: trip.timezone,
        isOvernight: input.isOvernight,
        estimatedFareMinor: BigInt(majorToMinor(input.estimatedFare)),
        isPerPerson: input.isPerPerson,
        currency: trip.currency,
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
      action: "TRANSPORT_SEGMENT_ADDED",
      entityType: "TransportSegment",
      entityId: segment.id,
      details: { mode: segment.mode, legType: segment.legType },
    });

    return apiV1Success({ segment: serializeSegment(segment) }, { status: 201, requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "POST /api/v1/trips/[tripId]/transport" });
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
    if (!id) throw new NotFoundError("Transport segment id required.");
    await mutateItinerary(tripId, async (tx) => {
      const { count } = await tx.transportSegment.deleteMany({ where: { id, tripId } });
      if (!count) throw new NotFoundError("Transport segment not found.");
    });
    return apiV1Success({ deleted: true }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "DELETE /api/v1/trips/[tripId]/transport" });
  }
}
