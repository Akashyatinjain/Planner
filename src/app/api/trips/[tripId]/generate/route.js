import { z } from "zod";
import { requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { generateTripItinerary } from "@/lib/ai/itinerary-pipeline";
import { recordAuditLog } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";

export async function POST(request, { params }) {
  try {
    const { tripId } = await params;
    const { user } = await requireTripAccess(tripId, "EDITOR");
    const body = await readJson(request, { optional: true });
    const { dayNumber = null } = z.object({
      dayNumber: z.coerce.number().int().positive().nullable().optional(),
    }).parse(body);

    const result = await generateTripItinerary({
      tripId,
      userId: user.id,
      targetDayNumber: dayNumber,
    });

    await recordAuditLog({
      tripId,
      userId: user.id,
      action: dayNumber ? "DAY_REGENERATED" : "ITINERARY_GENERATED",
      entityType: "Trip",
      entityId: tripId,
      details: { dayNumber, provider: result.provider },
    });

    await publishTripEvent(tripId, "itinerary.updated", {
      actorId: user.id,
      reason: dayNumber ? `Regenerated Day ${dayNumber}` : "Generated full itinerary",
    });

    return apiSuccess(result);
  } catch (error) {
    if (error?.code === "P2028") {
      console.error("[ITINERARY_SAVE_TIMEOUT]", error.code);
      return apiError("Saving the itinerary timed out. Please retry generation.", 503);
    }
    return handleApiError(error);
  }
}
