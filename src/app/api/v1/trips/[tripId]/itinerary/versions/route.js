import { requireAuth } from "@/lib/authorization";
import { itineraryService } from "@/server/services/itinerary.service";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function GET(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    await requireAuth();
    const { tripId } = await params;
    const versions = await itineraryService.listVersions(tripId);
    return apiV1Success({ versions }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "GET /api/v1/trips/[tripId]/itinerary/versions",
    });
  }
}
