import { verifyOriginCsrf } from "@/server/security/csrf";
import { z } from "zod";
import { AuthzError, requireTripAccess } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { resolveTimeSlot } from "@/lib/ai/schemas";
import { mutateItinerary } from "@/lib/itinerary-helpers";
import { recordAuditLog } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";

const createActivitySchema = z.object({
  dayId: z.string().min(1),
  title: z.string().trim().min(2, "Title is required").max(160),
  description: z.string().max(1500).optional(),
  activityType: z.string().optional().default("SIGHTSEEING"),
  locationName: z.string().trim().min(2, "Location is required").max(250),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  startTime: z.string().optional().default("10:00"),
  endTime: z.string().optional().default("11:30"),
  durationMinutes: z.coerce.number().int().min(10).max(720).optional().default(90),
  estimatedCost: z.coerce.number().nonnegative().optional().default(0),
  transportationMode: z.string().optional().default("WALKING"),
  notes: z.string().max(1500).optional(),
  bookingUrl: z.string().url().nullable().optional(),
});

export async function POST(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const { tripId } = await params;
    const { user, trip } = await requireTripAccess(tripId, "EDITOR");
    const body = await readJson(request);
    const data = createActivitySchema.parse(body);

    const { activity, dayNumber } = await mutateItinerary(tripId, async (tx) => {
      const day = await tx.itineraryDay.findFirst({
        where: { id: data.dayId, tripId },
        include: { activities: { select: { sortOrder: true }, orderBy: { sortOrder: "desc" }, take: 1 } },
      });

      if (!day) {
        throw new AuthzError("Itinerary day not found for this trip.", 404);
      }

      const activity = await tx.activity.create({
        data: {
          dayId: day.id,
          tripId,
          title: data.title,
          description: data.description || null,
          activityType: data.activityType,
          locationName: data.locationName,
          latitude: data.latitude ?? null,
          longitude: data.longitude ?? null,
          startTime: data.startTime,
          endTime: data.endTime,
          durationMinutes: data.durationMinutes,
          estimatedCost: data.estimatedCost,
          currency: trip.currency,
          costBasis: "User-entered estimate",
          transportationMode: data.transportationMode,
          notes: data.notes || null,
          bookingUrl: data.bookingUrl || null,
          verificationStatus: "ESTIMATED",
          sortOrder: (day.activities[0]?.sortOrder ?? -1) + 1,
          timeSlot: resolveTimeSlot(data.startTime),
        },
      });

      return { activity, dayNumber: day.dayNumber };
    });
    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "ACTIVITY_ADDED",
      entityType: "Activity",
      entityId: activity.id,
      details: { title: activity.title, dayNumber },
    });
    await publishTripEvent(tripId, "itinerary.updated", { actorId: user.id });

    return apiSuccess(
      { activity: { ...activity, estimatedCost: Number(activity.estimatedCost) } },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
