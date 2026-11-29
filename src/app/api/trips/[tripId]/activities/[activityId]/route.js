import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { resolveTimeSlot } from "@/lib/ai/schemas";
import { mutateItinerary } from "@/lib/itinerary-helpers";
import { recordAuditLog } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";

const updateSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().max(1500).nullable().optional(),
  locationName: z.string().trim().min(2).max(250).optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  durationMinutes: z.coerce.number().int().min(10).max(720).optional(),
  estimatedCost: z.coerce.number().nonnegative().optional(),
  transportationMode: z.string().optional(),
  notes: z.string().max(2000).nullable().optional(),
  isCompleted: z.boolean().optional(),
  isLocked: z.boolean().optional(),
  bookingUrl: z.string().nullable().optional(),
  expectedVersion: z.number().int().optional(),
});

export async function PATCH(request, { params }) {
  try {
    const { tripId, activityId } = await params;
    const { user } = await requireTripAccess(tripId, "EDITOR");
    const body = await readJson(request);
    const parsed = updateSchema.parse(body);

    const existing = await prisma.activity.findFirst({
      where: { id: activityId, tripId },
    });
    if (!existing) {
      return apiError("Activity not found.", 404);
    }

    if (
      parsed.expectedVersion !== undefined &&
      parsed.expectedVersion !== existing.version
    ) {
      return apiError("Activity was updated concurrently. Refresh to view latest changes.", 409);
    }

    const updated = await mutateItinerary(tripId, (tx) =>
      tx.activity.update({
        where: { id: activityId, tripId, version: parsed.expectedVersion },
        data: {
          ...(parsed.title !== undefined ? { title: parsed.title } : {}),
          ...(parsed.description !== undefined ? { description: parsed.description } : {}),
          ...(parsed.locationName !== undefined ? { locationName: parsed.locationName } : {}),
          ...(parsed.startTime !== undefined
            ? { startTime: parsed.startTime, timeSlot: resolveTimeSlot(parsed.startTime) }
            : {}),
          ...(parsed.endTime !== undefined ? { endTime: parsed.endTime } : {}),
          ...(parsed.durationMinutes !== undefined ? { durationMinutes: parsed.durationMinutes } : {}),
          ...(parsed.estimatedCost !== undefined ? { estimatedCost: parsed.estimatedCost } : {}),
          ...(parsed.transportationMode !== undefined
            ? { transportationMode: parsed.transportationMode }
            : {}),
          ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
          ...(parsed.isCompleted !== undefined ? { isCompleted: parsed.isCompleted } : {}),
          ...(parsed.isLocked !== undefined ? { isLocked: parsed.isLocked } : {}),
          ...(parsed.bookingUrl !== undefined ? { bookingUrl: parsed.bookingUrl } : {}),
          version: { increment: 1 },
        },
      })
    ).catch((error) => {
      if (error.code === "P2025" && parsed.expectedVersion !== undefined) return null;
      throw error;
    });
    if (!updated) return apiError("Activity was updated concurrently. Refresh to view latest changes.", 409);

    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "ACTIVITY_UPDATED",
      entityType: "Activity",
      entityId: activityId,
      details: parsed,
    });
    await publishTripEvent(tripId, "itinerary.updated", { actorId: user.id });

    return apiSuccess({
      activity: { ...updated, estimatedCost: Number(updated.estimatedCost) },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request, { params }) {
  try {
    const { tripId, activityId } = await params;
    const { user } = await requireTripAccess(tripId, "EDITOR");

    const existing = await prisma.activity.findFirst({
      where: { id: activityId, tripId },
    });
    if (!existing) {
      return apiError("Activity not found.", 404);
    }

    await mutateItinerary(tripId, (tx) => tx.activity.delete({ where: { id: activityId, tripId } }));
    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "ACTIVITY_DELETED",
      entityType: "Activity",
      entityId: activityId,
      details: { title: existing.title },
    });
    await publishTripEvent(tripId, "itinerary.updated", { actorId: user.id });

    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
