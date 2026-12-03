import { requireAuth } from "@/lib/authorization";
import { itineraryService } from "@/server/services/itinerary.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export const maxDuration = 300;

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { jobId } = await params;
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() || null;
    const result = await itineraryService.retryJob(jobId, user.id, { idempotencyKey });
    return apiV1Success(result, { status: 202, requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "POST /api/v1/generation-jobs/[jobId]/retry",
    });
  }
}
