import { requireAuth } from "@/lib/authorization";
import { placesIntegrationService } from "@/server/integrations/places/places.service";
import { NotFoundError } from "@/lib/errors";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function GET(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    await requireAuth();
    const { placeId } = await params;
    const place = await placesIntegrationService.getPlaceDetails(placeId);
    if (!place) {
      throw new NotFoundError("Place reference not found.");
    }
    return apiV1Success({ place }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/places/[placeId]" });
  }
}
