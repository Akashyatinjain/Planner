import { requireAuth } from "@/lib/authorization";
import { itineraryService } from "@/server/services/itinerary.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { enforceRateLimit } from "@/lib/rate-limit";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";

export async function POST(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    await enforceRateLimit(`optimize:${user.id}`, 30, 60);
    const { tripId } = await params;
    const body = await readJson(request);
    const result = await itineraryService.optimizeDay(tripId, user.id, body);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
