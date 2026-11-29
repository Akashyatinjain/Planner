import { requireAuth } from "@/lib/authorization";
import { tripService } from "@/server/services/trip.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export async function GET(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireAuth();
    const { tripId } = await params;
    const result = await tripService.getTrip(tripId, user.id);
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/trips/[tripId]" });
  }
}

export async function PATCH(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const body = await readV1Json(request);
    const trip = await tripService.updateTrip(tripId, user.id, body);
    return apiV1Success({ trip }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "PATCH /api/v1/trips/[tripId]" });
  }
}

export async function DELETE(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const result = await tripService.deleteTrip(tripId, user.id);
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "DELETE /api/v1/trips/[tripId]" });
  }
}
