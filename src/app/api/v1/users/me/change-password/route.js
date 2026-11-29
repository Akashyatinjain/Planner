import { requireAuth } from "@/lib/authorization";
import { userService } from "@/server/services/user.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { enforceRateLimit } from "@/lib/rate-limit";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export async function POST(request) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const authUser = await requireAuth();
    await enforceRateLimit(`v1:change-password:${authUser.id}`, 10, 300);
    const body = await readV1Json(request);
    const result = await userService.changePassword(authUser.id, body);
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "POST /api/v1/users/me/change-password" });
  }
}
