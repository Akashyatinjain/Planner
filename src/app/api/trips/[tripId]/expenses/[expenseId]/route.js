import { requireAuth } from "@/lib/authorization";
import { financeService } from "@/server/services/finance.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";

export async function PATCH(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, expenseId } = await params;
    const body = await readJson(request);
    const expense = await financeService.updateExpense(tripId, expenseId, user.id, body);
    return apiSuccess({ expense });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId, expenseId } = await params;
    const result = await financeService.deleteExpense(tripId, expenseId, user.id);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
