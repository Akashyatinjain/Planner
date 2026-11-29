import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess, requireTripParticipants } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { createNotification, recordAuditLog } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";

const settlementSchema = z.object({
  fromUserId: z.string().min(1),
  toUserId: z.string().min(1),
  amount: z.coerce.number().finite().min(0.01).max(9_999_999_999.99),
  notes: z.string().max(300).optional(),
  confirmImmediately: z.boolean().optional().default(false),
});

export async function GET(_request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "VIEWER");

    const settlements = await prisma.settlement.findMany({
      where: { tripId },
      orderBy: { createdAt: "desc" },
      include: {
        fromUser: { select: { id: true, name: true, image: true } },
        toUser: { select: { id: true, name: true, image: true } },
      },
    });

    return apiSuccess({
      settlements: settlements.map((s) => ({
        ...s,
        amount: Number(s.amount),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request, { params }) {
  try {
    const { tripId } = await params;
    const { user, trip } = await requireTripAccess(tripId, "EDITOR");
    const body = await readJson(request);
    const data = settlementSchema.parse(body);
    if (data.fromUserId === data.toUserId) return apiError("Choose two different trip members.", 422);
    await requireTripParticipants(trip, [data.fromUserId, data.toUserId]);

    const canConfirm = data.confirmImmediately && (user.id === data.toUserId || trip.ownerId === user.id);

    const settlement = await prisma.settlement.create({
      data: {
        tripId,
        fromUserId: data.fromUserId,
        toUserId: data.toUserId,
        amount: data.amount,
        currency: trip.currency,
        notes: data.notes || null,
        status: canConfirm ? "CONFIRMED" : "PENDING",
        settledAt: canConfirm ? new Date() : null,
        confirmedById: canConfirm ? user.id : null,
      },
      include: {
        fromUser: { select: { id: true, name: true } },
        toUser: { select: { id: true, name: true } },
      },
    });

    await createNotification({
      userId: data.toUserId,
      tripId,
      type: "SETTLEMENT",
      title: "Settlement recorded",
      message: `${settlement.fromUser.name || "A member"} marked ${data.amount} ${trip.currency} as settled.`,
      actionUrl: `/trips/${tripId}/expenses`,
    });

    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "SETTLEMENT_RECORDED",
      entityType: "Settlement",
      entityId: settlement.id,
      details: { amount: data.amount, status: settlement.status },
    });
    await publishTripEvent(tripId, "expenses.updated", { actorId: user.id });

    return apiSuccess(
      { settlement: { ...settlement, amount: Number(settlement.amount) } },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
