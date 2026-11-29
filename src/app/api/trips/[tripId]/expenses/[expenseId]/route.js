import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { recordAuditLog } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";

export async function DELETE(_request, { params }) {
  try {
    const { tripId, expenseId } = await params;
    const { user } = await requireTripAccess(tripId, "EDITOR");

    const existing = await prisma.expense.findFirst({
      where: { id: expenseId, tripId },
    });
    if (!existing) {
      return apiError("Expense not found.", 404);
    }

    await prisma.expense.delete({ where: { id: expenseId } });
    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "EXPENSE_DELETED",
      entityType: "Expense",
      entityId: expenseId,
      details: { title: existing.title },
    });
    await publishTripEvent(tripId, "expenses.updated", { actorId: user.id });

    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
