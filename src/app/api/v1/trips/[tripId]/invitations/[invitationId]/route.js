import { requireAuth } from "@/lib/authorization";
import { collaborationService } from "@/server/services/collaboration.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function DELETE(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, invitationId } = await params;
    const invitation = await collaborationService.revokeInvitation(tripId, invitationId, user.id);
    return apiV1Success({ invitation }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "DELETE /api/v1/trips/[tripId]/invitations/[invitationId]",
    });
  }
}
