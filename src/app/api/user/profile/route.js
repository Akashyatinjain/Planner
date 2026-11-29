import { requireAuth } from "@/lib/authorization";
import { userService } from "@/server/services/user.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { enforceRateLimit } from "@/lib/rate-limit";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";

export async function GET() {
  try {
    const authUser = await requireAuth();
    const user = await userService.getMe(authUser.id);
    return apiSuccess({ user });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    verifyOriginCsrf(request);
    const authUser = await requireAuth();
    await enforceRateLimit(`user-profile:${authUser.id}`, 30, 60);
    const body = await readJson(request);
    const user = await userService.updateMe(authUser.id, body);
    return apiSuccess({ user });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    verifyOriginCsrf(request);
    const authUser = await requireAuth();
    await enforceRateLimit(`user-delete:${authUser.id}`, 5, 300);
    const body = await readJson(request);
    const result = await userService.deleteAccount(authUser.id, body);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
