import { requireAuth } from "@/lib/authorization";
import { financeService } from "@/server/services/finance.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";

export async function GET(_request, { params }) {
  try {
    await requireAuth();
    const { tripId } = await params;
    const stats = await financeService.getBudget(tripId);
    const estimatedActivitiesTotal = stats.summary?.estimatedMajor ?? 0;
    return apiSuccess({
      categories: stats.categories,
      expenses: stats.expenses,
      estimatedActivitiesTotal,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const body = await readJson(request);
    await financeService.updateBudget(tripId, user.id, body);
    return apiSuccess({ updated: true });
  } catch (error) {
    return handleApiError(error);
  }
}
