import { requireAuth } from "@/lib/authorization";
import { financeService } from "@/server/services/finance.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function PATCH(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, settlementId } = await params;
    const settlement = await financeService.confirmSettlement(tripId, settlementId, user.id);
    return apiV1Success({ settlement }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "PATCH /api/v1/trips/[tripId]/settlements/[settlementId]",
    });
  }
}

export async function DELETE(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, settlementId } = await params;
    const result = await financeService.deleteSettlement(tripId, settlementId, user.id);
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "DELETE /api/v1/trips/[tripId]/settlements/[settlementId]",
    });
  }
}
