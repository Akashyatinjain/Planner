import { requireAuth } from "@/lib/authorization";
import { collaborationService } from "@/server/services/collaboration.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const body = await readV1Json(request);
    const originUrl = new URL(request.url).origin;
    const result = await collaborationService.createInvitation(tripId, user.id, body, originUrl);
    return apiV1Success(result, { status: 201, requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "POST /api/v1/trips/[tripId]/invitations",
    });
  }
}

export async function DELETE(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const { searchParams } = new URL(request.url);
    const invitationId = searchParams.get("invitationId");
    const invitation = await collaborationService.revokeInvitation(tripId, invitationId, user.id);
    return apiV1Success({ invitation }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "DELETE /api/v1/trips/[tripId]/invitations",
    });
  }
}
