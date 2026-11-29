import { requireAuth } from "@/lib/authorization";
import { financeService } from "@/server/services/finance.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export async function GET(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    await requireAuth();
    const { tripId } = await params;
    const data = await financeService.getSettlements(tripId);
    return apiV1Success(data, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "GET /api/v1/trips/[tripId]/settlements",
    });
  }
}

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const body = await readV1Json(request);
    const settlement = await financeService.createSettlement(tripId, user.id, body);
    return apiV1Success({ settlement }, { status: 201, requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "POST /api/v1/trips/[tripId]/settlements",
    });
  }
}
