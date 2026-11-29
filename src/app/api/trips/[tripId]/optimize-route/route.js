import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { optimizeDayActivities } from "@/lib/routing";
import { recordAuditLog } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";

const optimizeSchema = z.object({
  dayId: z.string().min(1),
  mode: z.enum(["WALKING", "CYCLING", "DRIVING"]).optional().default("DRIVING"),
  apply: z.boolean().optional().default(false),
});

export async function POST(request, { params }) {
  try {
    const { tripId } = await params;
    const { user, trip } = await requireTripAccess(tripId, "EDITOR");
    const body = await readJson(request);
    const { dayId, mode, apply } = optimizeSchema.parse(body);

    const day = await prisma.itineraryDay.findFirst({
      where: { id: dayId, tripId },
      include: { activities: { orderBy: { sortOrder: "asc" } } },
    });

    if (!day) {
      return apiError("Itinerary day not found.", 404);
    }

    const result = await optimizeDayActivities(day.activities, { mode });

    if (apply) {
      await prisma.$transaction([
        prisma.trip.update({
          where: { id: tripId, version: trip.version },
          data: { version: { increment: 1 } },
        }),
        ...result.orderedActivities.map((act, idx) =>
          prisma.activity.update({
            where: { id: act.id, tripId, dayId, version: act.version },
            data: {
              sortOrder: idx,
              distanceFromPrevKm: act.distanceFromPrevKm ?? null,
              travelTimeFromPrevMin: act.travelTimeFromPrevMin ?? null,
              version: { increment: 1 },
            },
          })
        ),
        prisma.itineraryDay.update({
          where: { id: day.id },
          data: {
            routeDistanceKm: result.optimizedDistanceKm,
            routeDurationMin: result.optimizedDurationMin,
            estimatedTravelTimeMin: result.optimizedDurationMin,
            routePolyline: result.polyline || Prisma.DbNull,
            isOptimized: true,
          },
        }),
      ]);

      await recordAuditLog({
        tripId,
        userId: user.id,
        action: "ROUTE_OPTIMIZED",
        entityType: "ItineraryDay",
        entityId: day.id,
        details: {
          dayNumber: day.dayNumber,
          mode,
          distanceSavedKm: result.distanceSavedKm,
          timeSavedMin: result.timeSavedMin,
        },
      });
      await publishTripEvent(tripId, "itinerary.updated", { actorId: user.id });
    }

    return apiSuccess({
      dayId: day.id,
      dayNumber: day.dayNumber,
      applied: apply,
      originalDistanceKm: result.originalDistanceKm,
      optimizedDistanceKm: result.optimizedDistanceKm,
      distanceSavedKm: result.distanceSavedKm,
      originalDurationMin: result.originalDurationMin,
      optimizedDurationMin: result.optimizedDurationMin,
      timeSavedMin: result.timeSavedMin,
      method: result.method,
      isApproximate: result.isApproximate,
      disclaimer: result.disclaimer,
      polyline: result.polyline,
      orderedIds: result.orderedActivities.map((a) => a.id),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
