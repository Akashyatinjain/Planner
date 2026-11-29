import { z } from "zod";
import { requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { runItineraryGeneration } from "@/server/planner/orchestrator";
import { enforceRateLimit } from "@/lib/rate-limit";
import { verifyOriginCsrf } from "@/server/security/csrf";

export async function POST(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const { tripId } = await params;
    const { user } = await requireTripAccess(tripId, "EDITOR");
    await enforceRateLimit(`legacy:generate:${user.id}`, 10, 300);

    const body = await readJson(request, { optional: true });
    const { dayNumber = null } = z
      .object({
        dayNumber: z.coerce.number().int().positive().nullable().optional(),
      })
      .parse(body);

    const result = await runItineraryGeneration({
      tripId,
      userId: user.id,
      targetDayNumber: dayNumber,
    });

    return apiSuccess(result);
  } catch (error) {
    if (error?.code === "P2028") {
      return apiError("Saving the itinerary timed out. Please retry generation.", 503);
    }
    return handleApiError(error);
  }
}
