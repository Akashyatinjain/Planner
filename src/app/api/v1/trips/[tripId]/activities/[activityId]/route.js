import { requireAuth } from "@/lib/authorization";
import { itineraryService } from "@/server/services/itinerary.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export async function PATCH(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, activityId } = await params;
    const body = await readV1Json(request);
    const activity = await itineraryService.updateActivity(tripId, activityId, user.id, body);
    return apiV1Success({ activity }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "PATCH /api/v1/trips/[tripId]/activities/[activityId]",
    });
  }
}

export async function DELETE(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, activityId } = await params;
    const result = await itineraryService.deleteActivity(tripId, activityId, user.id);
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "DELETE /api/v1/trips/[tripId]/activities/[activityId]",
    });
  }
}
