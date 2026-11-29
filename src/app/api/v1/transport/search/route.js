import { requireAuth } from "@/lib/authorization";
import { transportIntegrationService } from "@/server/integrations/transport/transport.service";
import { enforceRateLimit } from "@/lib/rate-limit";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function GET(request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireAuth();
    await enforceRateLimit(`v1:transport:${user.id}`, 30, 60);
    const { searchParams } = new URL(request.url);
    const result = await transportIntegrationService.searchTransport({
      origin: searchParams.get("origin") || "",
      destination: searchParams.get("destination") || "",
      travellers: Number(searchParams.get("travellers")) || 2,
      startDate: searchParams.get("startDate") || undefined,
      currency: searchParams.get("currency") || "INR",
    });
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/transport/search" });
  }
}
