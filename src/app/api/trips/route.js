import { requireAuth } from "@/lib/authorization";
import { tripService } from "@/server/services/trip.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";

export async function GET(request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const res = await tripService.listTrips(user.id, {
      q: searchParams.get("q") || undefined,
      status: searchParams.get("status") || undefined,
      sort: searchParams.get("sort") || undefined,
    });
    return apiSuccess({ trips: res.items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const body = await readJson(request);
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() || null;
    const trip = await tripService.createTrip(user.id, body, { idempotencyKey });
    return apiSuccess({ trip }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
