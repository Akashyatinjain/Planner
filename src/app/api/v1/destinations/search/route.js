import { placesIntegrationService } from "@/server/integrations/places/places.service";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function GET(request) {
  const requestId = resolveRequestId(request);
  try {
    await enforceRateLimit(`v1:dest-search:${getClientIp(request)}`, 60, 60);
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") || searchParams.get("query") || "";
    const limit = Math.min(12, Math.max(1, Number(searchParams.get("limit")) || 6));
    const result = await placesIntegrationService.searchDestinations(q, { limit });
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/destinations/search" });
  }
}
