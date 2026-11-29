import { requireAuth } from "@/lib/authorization";
import { itineraryService } from "@/server/services/itinerary.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";

export async function PATCH(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, activityId } = await params;
    const body = await readJson(request);
    const activity = await itineraryService.updateActivity(tripId, activityId, user.id, body);
    return apiSuccess({ activity });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, activityId } = await params;
    const result = await itineraryService.deleteActivity(tripId, activityId, user.id);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
