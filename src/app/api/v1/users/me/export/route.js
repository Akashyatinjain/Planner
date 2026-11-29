import { requireAuth } from "@/lib/authorization";
import { userService } from "@/server/services/user.service";
import { enforceRateLimit } from "@/lib/rate-limit";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function GET(request) {
  const requestId = resolveRequestId(request);
  try {
    const authUser = await requireAuth();
    await enforceRateLimit(`v1:user-export:${authUser.id}`, 5, 300);
    const data = await userService.exportPersonalData(authUser.id);
    return apiV1Success(data, {
      requestId,
      headers: {
        "Content-Disposition": `attachment; filename="tripcraft-personal-data.json"`,
      },
    });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/users/me/export" });
  }
}
