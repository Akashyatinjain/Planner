import { requireAuth } from "@/lib/authorization";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";
import { assistantService } from "@/server/services/assistant.service";

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { id } = await params;
    const body = await readV1Json(request);
    const result = await assistantService.applyProposal({
      user,
      messageId: id,
      rawInput: body,
    });
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "POST /api/v1/assistant/proposals/[id]/apply",
    });
  }
}
