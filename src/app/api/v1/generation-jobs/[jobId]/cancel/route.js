import { requireAuth } from "@/lib/authorization";
import { itineraryService } from "@/server/services/itinerary.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { jobId } = await params;
    const job = await itineraryService.cancelJob(jobId, user.id);
    return apiV1Success({ job }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "POST /api/v1/generation-jobs/[jobId]/cancel",
    });
  }
}
