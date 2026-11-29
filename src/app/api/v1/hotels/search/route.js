import { requireAuth } from "@/lib/authorization";
import { hotelsIntegrationService } from "@/server/integrations/hotels/hotels.service";
import { enforceRateLimit } from "@/lib/rate-limit";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function GET(request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireAuth();
    await enforceRateLimit(`v1:hotels:${user.id}`, 30, 60);
    const { searchParams } = new URL(request.url);
    const result = await hotelsIntegrationService.searchStays({
      destination: searchParams.get("destination") || searchParams.get("q") || "",
      checkIn: searchParams.get("checkIn") || undefined,
      checkOut: searchParams.get("checkOut") || undefined,
      adults: Number(searchParams.get("adults")) || 2,
      travelStyle: searchParams.get("travelStyle") || "STANDARD",
      currency: searchParams.get("currency") || "INR",
    });
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/hotels/search" });
  }
}
