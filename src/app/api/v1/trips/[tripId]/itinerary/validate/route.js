import { verifyOriginCsrf } from "@/server/security/csrf";
import { requireAuth } from "@/lib/authorization";
import { itineraryService } from "@/server/services/itinerary.service";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const result = await itineraryService.validateTrip(tripId, user.id);
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "POST /api/v1/trips/[tripId]/itinerary/validate",
    });
  }
}
