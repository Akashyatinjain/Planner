import { requireAuth } from "@/lib/authorization";
import { financeService } from "@/server/services/finance.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";

export async function GET(_request, { params }) {
  try {
    await requireAuth();
    const { tripId } = await params;
    const expenses = await financeService.listExpenses(tripId);
    return apiSuccess({ expenses });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const body = await readJson(request);
    const expense = await financeService.createExpense(tripId, user.id, body);
    return apiSuccess({ expense }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
