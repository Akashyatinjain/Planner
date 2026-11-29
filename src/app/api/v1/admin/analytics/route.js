import { requireAdmin } from "@/lib/authorization";
import { adminRepository } from "@/server/repositories/admin.repository";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function GET(request) {
  const requestId = resolveRequestId(request);
  try {
    await requireAdmin();
    const { searchParams } = new URL(request.url);
    const days = Math.min(90, Math.max(1, Number(searchParams.get("days")) || 30));
    const analytics = await adminRepository.getAnalyticsOverview({ days });
    return apiV1Success(analytics, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/admin/analytics" });
  }
}
