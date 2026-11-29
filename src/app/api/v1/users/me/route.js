import { requireAuth } from "@/lib/authorization";
import { userService } from "@/server/services/user.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { enforceRateLimit } from "@/lib/rate-limit";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export async function GET(request) {
  const requestId = resolveRequestId(request);
  try {
    const authUser = await requireAuth();
    const profile = await userService.getMe(authUser.id);
    return apiV1Success({ user: profile }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/users/me" });
  }
}

export async function PATCH(request) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const authUser = await requireAuth();
    await enforceRateLimit(`v1:user-profile:${authUser.id}`, 30, 60);
    const body = await readV1Json(request);
    const updated = await userService.updateMe(authUser.id, body);
    return apiV1Success({ user: updated }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "PATCH /api/v1/users/me" });
  }
}

export async function DELETE(request) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const authUser = await requireAuth();
    await enforceRateLimit(`v1:user-delete:${authUser.id}`, 5, 300);
    const body = await readV1Json(request);
    const result = await userService.deleteAccount(authUser.id, body);
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "DELETE /api/v1/users/me" });
  }
}
