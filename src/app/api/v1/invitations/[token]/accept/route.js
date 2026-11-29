import { requireAuth } from "@/lib/authorization";
import { collaborationService } from "@/server/services/collaboration.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { token } = await params;
    const body = await readV1Json(request, { optional: true });
    const action = body?.action === "DECLINE" ? "DECLINE" : "ACCEPT";
    const result = await collaborationService.respondToInvitation(token, user, action);
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "POST /api/v1/invitations/[token]/accept",
    });
  }
}
