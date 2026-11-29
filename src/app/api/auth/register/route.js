import { authService } from "@/server/services/auth.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request) {
  try {
    verifyOriginCsrf(request);
    await enforceRateLimit(`register:${getClientIp(request)}`, 10, 300);
    const body = await readJson(request);
    const result = await authService.registerUser(body);
    return apiSuccess(result, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
