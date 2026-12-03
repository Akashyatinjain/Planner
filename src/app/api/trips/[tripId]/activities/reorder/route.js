import { verifyOriginCsrf } from "@/server/security/csrf";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AuthzError, requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { mutateItinerary } from "@/lib/itinerary-helpers";
import { publishTripEvent } from "@/lib/realtime";

const reorderSchema = z.object({
  updates: z.array(
    z.object({
      id: z.string(),
      dayId: z.string(),
      sortOrder: z.number().int().nonnegative(),
    })
  ),
});

export async function POST(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const { tripId } = await params;
    const { user } = await requireTripAccess(tripId, "EDITOR");
    const body = await readJson(request);
    const { updates } = reorderSchema.parse(body);
    const activityIds = new Set(updates.map((item) => item.id));
    const dayIds = [...new Set(updates.map((item) => item.dayId))];
    if (activityIds.size !== updates.length) return apiError("Each activity can only be moved once.", 422);
    if (!updates.length) return apiSuccess({ updatedCount: 0 });

    await mutateItinerary(tripId, async (tx) => {
      const dayCount = await tx.itineraryDay.count({ where: { id: { in: dayIds }, tripId } });
      if (dayCount !== dayIds.length) throw new AuthzError("Itinerary day not found for this trip.", 404);

      for (const item of updates) {
        await tx.activity.update({
          where: { id: item.id, tripId },
          data: { dayId: item.dayId, sortOrder: item.sortOrder, version: { increment: 1 } },
        });
      }
    });

    await publishTripEvent(tripId, "itinerary.updated", { actorId: user.id });

    return apiSuccess({ updatedCount: updates.length });
  } catch (error) {
    return handleApiError(error);
  }
}
