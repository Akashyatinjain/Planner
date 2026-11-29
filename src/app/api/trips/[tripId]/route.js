import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { tripUpdateSchema } from "@/lib/validations/trip";
import { calculateDurationDays } from "@/lib/utils";
import { recordAuditLog } from "@/lib/audit";

export async function GET(_request, { params }) {
  try {
    const { tripId } = await params;
    const { role } = await requireTripAccess(tripId, "VIEWER");

    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        owner: { select: { id: true, name: true, email: true, image: true } },
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, image: true } },
          },
        },
        days: {
          orderBy: { dayNumber: "asc" },
          include: {
            activities: {
              orderBy: { sortOrder: "asc" },
            },
          },
        },
        budgetCategories: true,
        expenses: {
          orderBy: { expenseDate: "desc" },
          include: {
            paidBy: { select: { id: true, name: true, image: true } },
            splits: {
              include: { user: { select: { id: true, name: true, image: true } } },
            },
          },
        },
      },
    });

    return apiSuccess({
      role,
      trip: {
        ...trip,
        totalBudget: Number(trip.totalBudget),
        estimatedTotalCost: Number(trip.estimatedTotalCost),
        days: trip.days.map((d) => ({
          ...d,
          estimatedCost: Number(d.estimatedCost),
          activities: d.activities.map((a) => ({
            ...a,
            estimatedCost: Number(a.estimatedCost),
          })),
        })),
        budgetCategories: trip.budgetCategories.map((b) => ({
          ...b,
          allocatedAmount: Number(b.allocatedAmount),
        })),
        expenses: trip.expenses.map((e) => ({
          ...e,
          amount: Number(e.amount),
          convertedAmount: Number(e.convertedAmount),
          exchangeRate: Number(e.exchangeRate),
          splits: e.splits.map((s) => ({
            ...s,
            owedAmount: Number(s.owedAmount),
            shareValue: Number(s.shareValue),
          })),
        })),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request, { params }) {
  try {
    const { tripId } = await params;
    const { user, trip } = await requireTripAccess(tripId, "EDITOR");
    const body = await readJson(request);
    const parsed = tripUpdateSchema.parse(body);

    if (
      parsed.expectedVersion !== undefined &&
      parsed.expectedVersion !== trip.version
    ) {
      return apiError(
        "This trip was modified by another collaborator. Refresh to load the latest version.",
        409
      );
    }

    const updateData = {
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.summary !== undefined ? { summary: parsed.summary } : {}),
      ...(parsed.status !== undefined ? { status: parsed.status } : {}),
      ...(parsed.totalBudget !== undefined ? { totalBudget: parsed.totalBudget } : {}),
      ...(parsed.currency !== undefined ? { currency: parsed.currency } : {}),
      ...(parsed.pace !== undefined ? { pace: parsed.pace } : {}),
      version: { increment: 1 },
    };

    if (parsed.startDate !== undefined || parsed.endDate !== undefined) {
      const start = parsed.startDate === undefined ? trip.startDate : new Date(parsed.startDate);
      const end = parsed.endDate === undefined ? trip.endDate : new Date(parsed.endDate);
      if (end < start) {
        return apiError("Return date cannot precede departure date.", 400);
      }
      updateData.startDate = start;
      updateData.endDate = end;
      updateData.durationDays = calculateDurationDays(start, end);
    }

    const updated = await prisma.trip.update({
      where: { id: tripId, version: parsed.expectedVersion ?? trip.version },
      data: updateData,
    }).catch((error) => {
      if (error.code === "P2025") return null;
      throw error;
    });
    if (!updated) {
      return apiError("This trip was modified by another collaborator. Refresh to load the latest version.", 409);
    }

    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "TRIP_UPDATED",
      entityType: "Trip",
      entityId: tripId,
      details: parsed,
    });

    return apiSuccess({
      trip: {
        ...updated,
        totalBudget: Number(updated.totalBudget),
        estimatedTotalCost: Number(updated.estimatedTotalCost),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "OWNER");

    await prisma.trip.delete({
      where: { id: tripId },
    });

    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
