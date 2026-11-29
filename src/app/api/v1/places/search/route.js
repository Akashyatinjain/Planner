import { requireAuth } from "@/lib/authorization";
import { placesIntegrationService } from "@/server/integrations/places/places.service";
import { enforceRateLimit } from "@/lib/rate-limit";
import { BadRequestError } from "@/lib/errors";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function GET(request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireAuth();
    await enforceRateLimit(`v1:places-search:${user.id}`, 40, 60);
    const { searchParams } = new URL(request.url);
    const latitude = Number(searchParams.get("lat") || searchParams.get("latitude"));
    const longitude = Number(searchParams.get("lng") || searchParams.get("longitude"));
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new BadRequestError("Valid latitude (lat) and longitude (lng) query params required.");
    }
    const interests = (searchParams.get("interests") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const limit = Math.min(30, Math.max(1, Number(searchParams.get("limit")) || 20));
    const result = await placesIntegrationService.searchNearbyPlaces({
      latitude,
      longitude,
      interests,
      limit,
      userId: user.id,
    });
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/places/search" });
  }
}
