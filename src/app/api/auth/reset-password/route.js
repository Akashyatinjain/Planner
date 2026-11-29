import { authService } from "@/server/services/auth.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request) {
  try {
    verifyOriginCsrf(request);
    await enforceRateLimit(`reset-password:${getClientIp(request)}`, 10, 300);
    const body = await readJson(request);
    const result = await authService.resetPassword(body);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
