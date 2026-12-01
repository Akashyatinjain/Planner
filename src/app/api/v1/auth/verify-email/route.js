import { authService } from "@/server/services/auth.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export async function POST(request) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    await enforceRateLimit(`v1:verify-email:${getClientIp(request)}`, 20, 300);
    const body = await readV1Json(request);
    const result = body?.resend === true
      ? await authService.resendVerification(body)
      : await authService.verifyEmail(body);
    return apiV1Success(result, { status: 200, requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "POST /api/v1/auth/verify-email" });
  }
}
