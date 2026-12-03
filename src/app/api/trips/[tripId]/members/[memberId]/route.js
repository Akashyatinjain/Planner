import { verifyOriginCsrf } from "@/server/security/csrf";
import { requireAuth } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { collaborationService } from "@/server/services/collaboration.service";

export async function PATCH(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, memberId } = await params;
    const body = await readJson(request);
    const data = await collaborationService.updateMemberRole(tripId, memberId, user.id, body);
    return apiSuccess(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, memberId } = await params;
    const data = await collaborationService.removeMember(tripId, memberId, user.id);
    return apiSuccess(data);
  } catch (error) {
    return handleApiError(error);
  }
}
