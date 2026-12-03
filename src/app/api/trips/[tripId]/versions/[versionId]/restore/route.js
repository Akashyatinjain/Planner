import { verifyOriginCsrf } from "@/server/security/csrf";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { mutateItinerary } from "@/lib/itinerary-helpers";
import { recordAuditLog } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";

export async function POST(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const { tripId, versionId } = await params;
    const { user } = await requireTripAccess(tripId, "EDITOR");

    const version = await prisma.itineraryVersion.findFirst({
      where: { id: versionId, tripId },
    });

    if (!version || !version.snapshot?.days) {
      return apiError("Itinerary snapshot not found.", 404);
    }

    await mutateItinerary(tripId, async (tx) => {
      await tx.itineraryDay.deleteMany({ where: { tripId } });
      if ("summary" in version.snapshot) {
        await tx.trip.update({ where: { id: tripId }, data: { summary: version.snapshot.summary } });
      }

      for (const day of version.snapshot.days) {
        await tx.itineraryDay.create({
          data: {
            tripId,
            dayNumber: day.dayNumber,
            date: new Date(day.date),
            title: day.title,
            description: day.description || null,
            estimatedCost: Number(day.estimatedCost || 0),
            estimatedTravelTimeMin: day.estimatedTravelTimeMin || 0,
            routeDistanceKm: day.routeDistanceKm || 0,
            routeDurationMin: day.routeDurationMin || 0,
            routePolyline: day.routePolyline ?? Prisma.DbNull,
            isOptimized: Boolean(day.isOptimized),
            weatherSnapshot: day.weatherSnapshot ?? Prisma.DbNull,
            activities: {
              create: (day.activities || []).map((a, idx) => ({
                tripId,
                title: a.title,
                description: a.description || null,
                activityType: a.activityType || "SIGHTSEEING",
                placeId: a.placeId || null,
                locationName: a.locationName,
                address: a.address || null,
                latitude: a.latitude ?? null,
                longitude: a.longitude ?? null,
                startTime: a.startTime || null,
                endTime: a.endTime || null,
                durationMinutes: a.durationMinutes || 60,
                estimatedCost: Number(a.estimatedCost || 0),
                currency: a.currency || "INR",
                costBasis: a.costBasis || null,
                transportationMode: a.transportationMode || null,
                distanceFromPrevKm: a.distanceFromPrevKm ?? null,
                travelTimeFromPrevMin: a.travelTimeFromPrevMin ?? null,
                openingHours: a.openingHours || null,
                bookingUrl: a.bookingUrl || null,
                sourceReferences: a.sourceReferences || [],
                verificationStatus: a.verificationStatus || "ESTIMATED",
                notes: a.notes || null,
                isCompleted: Boolean(a.isCompleted),
                isLocked: Boolean(a.isLocked),
                sortOrder: a.sortOrder ?? idx,
                timeSlot: a.timeSlot || "MORNING",
              })),
            },
          },
        });
      }
    });

    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "ITINERARY_RESTORED",
      entityType: "ItineraryVersion",
      entityId: versionId,
      details: { versionNumber: version.versionNumber, label: version.label },
    });
    await publishTripEvent(tripId, "itinerary.updated", { actorId: user.id });

    return apiSuccess({ restored: true });
  } catch (error) {
    return handleApiError(error);
  }
}
