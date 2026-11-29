import { requireAuth } from "@/lib/authorization";
import { itineraryService } from "@/server/services/itinerary.service";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function GET(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireAuth();
    const { jobId } = await params;
    const job = await itineraryService.getJob(jobId, user.id);
    return apiV1Success({ job }, { requestId, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "GET /api/v1/generation-jobs/[jobId]",
    });
  }
}
