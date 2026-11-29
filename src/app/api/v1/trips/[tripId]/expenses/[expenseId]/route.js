import { requireAuth } from "@/lib/authorization";
import { financeService } from "@/server/services/finance.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export async function PATCH(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, expenseId } = await params;
    const body = await readV1Json(request);
    const expense = await financeService.updateExpense(tripId, expenseId, user.id, body);
    return apiV1Success({ expense }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "PATCH /api/v1/trips/[tripId]/expenses/[expenseId]",
    });
  }
}

export async function DELETE(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, expenseId } = await params;
    const result = await financeService.deleteExpense(tripId, expenseId, user.id);
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "DELETE /api/v1/trips/[tripId]/expenses/[expenseId]",
    });
  }
}
