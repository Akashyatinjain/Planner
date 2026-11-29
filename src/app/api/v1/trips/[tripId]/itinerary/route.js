import { requireAuth } from "@/lib/authorization";
import { itineraryService } from "@/server/services/itinerary.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export async function GET(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireAuth();
    const { tripId } = await params;
    const data = await itineraryService.getItinerary(tripId, user.id);
    return apiV1Success(data, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "GET /api/v1/trips/[tripId]/itinerary",
    });
  }
}

export async function PATCH(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const body = await readV1Json(request);
    const itinerary = await itineraryService.patchMetadata(tripId, user.id, body);
    return apiV1Success({ itinerary }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "PATCH /api/v1/trips/[tripId]/itinerary",
    });
  }
}
