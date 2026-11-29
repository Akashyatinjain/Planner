import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { publishTripEvent } from "@/lib/realtime";

export async function PATCH(_request, { params }) {
  try {
    const { tripId, settlementId } = await params;
    const { user, trip } = await requireTripAccess(tripId, "VIEWER");

    const existing = await prisma.settlement.findFirst({
      where: { id: settlementId, tripId },
    });
    if (!existing) {
      return apiError("Settlement not found.", 404);
    }

    if (user.id !== existing.toUserId && user.id !== trip.ownerId) {
      return apiError("Only the recipient or trip owner can confirm this settlement.", 403);
    }
    if (existing.status === "CONFIRMED") {
      return apiSuccess({ settlement: { ...existing, amount: Number(existing.amount) } });
    }

    const updated = await prisma.settlement.update({
      where: { id: settlementId, tripId, status: "PENDING" },
      data: {
        status: "CONFIRMED",
        settledAt: new Date(),
        confirmedById: user.id,
      },
    }).catch((error) => {
      if (error.code === "P2025") return null;
      throw error;
    });
    if (!updated) return apiError("This settlement changed. Refresh to see its current status.", 409);

    await publishTripEvent(tripId, "expenses.updated", { actorId: user.id });

    return apiSuccess({
      settlement: { ...updated, amount: Number(updated.amount) },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
