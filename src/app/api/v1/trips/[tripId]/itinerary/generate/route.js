import { requireAuth } from "@/lib/authorization";
import { itineraryService } from "@/server/services/itinerary.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { enforceRateLimit } from "@/lib/rate-limit";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export const maxDuration = 300;

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    await enforceRateLimit(`v1:generate:${user.id}`, 10, 300);
    const { tripId } = await params;
    const body = await readV1Json(request, { optional: true });
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() || null;
    const result = await itineraryService.startGeneration(tripId, user.id, {
      dayNumber: body?.dayNumber ?? null,
      idempotencyKey,
    });
    return apiV1Success(result, { status: 202, requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "POST /api/v1/trips/[tripId]/itinerary/generate",
    });
  }
}
