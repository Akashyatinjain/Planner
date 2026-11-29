import { requireAuth } from "@/lib/authorization";
import { userService } from "@/server/services/user.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { enforceRateLimit } from "@/lib/rate-limit";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";

export async function POST(request) {
  try {
    verifyOriginCsrf(request);
    const authUser = await requireAuth();
    await enforceRateLimit(`change-password:${authUser.id}`, 10, 300);
    const body = await readJson(request);
    const result = await userService.changePassword(authUser.id, body);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
