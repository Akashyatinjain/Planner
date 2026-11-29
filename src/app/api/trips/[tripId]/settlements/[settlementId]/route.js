import { requireAuth } from "@/lib/authorization";
import { financeService } from "@/server/services/finance.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiSuccess, handleApiError } from "@/lib/api-response";

export async function PATCH(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, settlementId } = await params;
    const settlement = await financeService.confirmSettlement(tripId, settlementId, user.id);
    return apiSuccess({ settlement });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, settlementId } = await params;
    const result = await financeService.deleteSettlement(tripId, settlementId, user.id);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
