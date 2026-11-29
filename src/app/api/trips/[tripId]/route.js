import { requireAuth } from "@/lib/authorization";
import { tripService } from "@/server/services/trip.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";

export async function GET(_request, { params }) {
  try {
    const user = await requireAuth();
    const { tripId } = await params;
    const result = await tripService.getTrip(tripId, user.id);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const body = await readJson(request);
    const trip = await tripService.updateTrip(tripId, user.id, body);
    return apiSuccess({ trip });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const result = await tripService.deleteTrip(tripId, user.id);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
