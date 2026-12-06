import { requireAuth } from "@/lib/authorization";
import { itineraryService } from "@/server/services/itinerary.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { enforceRateLimit } from "@/lib/rate-limit";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    await enforceRateLimit(`v1:delay:${user.id}`, 30, 300);
    const { tripId } = await params;
    const body = await readV1Json(request);
    const result = await itineraryService.reportDelay(tripId, user.id, body);
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "POST /api/v1/trips/[tripId]/itinerary/delay",
    });
  }
}
