import { requireAuth } from "@/lib/authorization";
import { weatherIntegrationService } from "@/server/integrations/weather/weather.service";
import { enforceRateLimit } from "@/lib/rate-limit";
import { BadRequestError } from "@/lib/errors";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function GET(request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireAuth();
    await enforceRateLimit(`v1:weather:${user.id}`, 40, 60);
    const { searchParams } = new URL(request.url);
    const latitude = Number(searchParams.get("lat") || searchParams.get("latitude"));
    const longitude = Number(searchParams.get("lng") || searchParams.get("longitude"));
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new BadRequestError("Valid lat and lng query parameters are required.");
    }

    const weather = await weatherIntegrationService.getWeather({
      latitude,
      longitude,
      startDate: searchParams.get("startDate") || undefined,
      endDate: searchParams.get("endDate") || undefined,
      timezone: searchParams.get("timezone") || "Asia/Kolkata",
      userId: user.id,
    });
    return apiV1Success(weather, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/weather" });
  }
}
