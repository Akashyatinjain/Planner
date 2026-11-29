import { requireAuth } from "@/lib/authorization";
import { tripService } from "@/server/services/trip.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const trip = await tripService.archiveTrip(tripId, user.id);
    return apiV1Success({ trip }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "POST /api/v1/trips/[tripId]/archive" });
  }
}
