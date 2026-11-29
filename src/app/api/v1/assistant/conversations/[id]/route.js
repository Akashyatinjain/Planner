import { requireAuth } from "@/lib/authorization";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";
import { assistantService } from "@/server/services/assistant.service";

export async function GET(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireAuth();
    const { id } = await params;
    const conversation = await assistantService.getConversation(user.id, id);
    return apiV1Success({ conversation }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "GET /api/v1/assistant/conversations/[id]",
    });
  }
}

export async function DELETE(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { id } = await params;
    const result = await assistantService.deleteConversation(user.id, id);
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "DELETE /api/v1/assistant/conversations/[id]",
    });
  }
}
