import { requireAuth } from "@/lib/authorization";
import { collaborationService } from "@/server/services/collaboration.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export async function PATCH(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, memberId } = await params;
    const body = await readV1Json(request);
    const data = await collaborationService.updateMemberRole(tripId, memberId, user.id, body);
    return apiV1Success(data, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "PATCH /api/v1/trips/[tripId]/members/[memberId]",
    });
  }
}

export async function DELETE(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, memberId } = await params;
    const data = await collaborationService.removeMember(tripId, memberId, user.id);
    return apiV1Success(data, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "DELETE /api/v1/trips/[tripId]/members/[memberId]",
    });
  }
}
