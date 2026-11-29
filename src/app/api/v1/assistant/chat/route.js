import { requireAuth } from "@/lib/authorization";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";
import { assistantService } from "@/server/services/assistant.service";

export async function POST(request) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const body = await readV1Json(request);
    const result = await assistantService.chat({ user, rawInput: body });
    return apiV1Success(result, { status: 201, requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "POST /api/v1/assistant/chat" });
  }
}
