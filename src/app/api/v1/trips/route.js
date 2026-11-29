import { requireAuth } from "@/lib/authorization";
import { tripService } from "@/server/services/trip.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  apiV1Paginated,
  apiV1Success,
  handleV1ApiError,
  readV1Json,
  resolveRequestId,
} from "@/lib/response";

export async function GET(request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const result = await tripService.listTrips(user.id, {
      q: searchParams.get("q") || undefined,
      status: searchParams.get("status") || undefined,
      sort: searchParams.get("sort") || undefined,
      page: searchParams.get("page") || undefined,
      limit: searchParams.get("limit") || undefined,
    });
    return apiV1Paginated(result.items, {
      page: result.page,
      limit: result.limit,
      total: result.total,
      requestId,
    });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/trips" });
  }
}

export async function POST(request) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    await enforceRateLimit(`v1:trips:create:${user.id}`, 25, 300);
    const body = await readV1Json(request);
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() || null;
    const trip = await tripService.createTrip(user.id, body, { idempotencyKey });
    return apiV1Success({ trip }, { status: 201, requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "POST /api/v1/trips" });
  }
}
