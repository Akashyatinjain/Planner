import { prisma } from "@/lib/db";
import { requireTripAccess, requireTripParticipants } from "@/lib/authorization";
import { BadRequestError, ConflictError, NotFoundError, AuthorizationError } from "@/lib/errors";
import { mulMoney, roundMoney } from "@/lib/money";
import {
  calculateExpenseSplits,
  computeMemberBalances,
  computeGreedySettlements,
} from "@/lib/expense-splitting";
import { recordAuditLog } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";
import { budgetRepository } from "@/server/repositories/budget.repository";
import { majorToMinor, normalizeDecimal } from "@/server/repositories/base";
import {
  budgetUpdateSchema,
  expenseCreateSchema,
  expenseUpdateSchema,
  settlementCreateSchema,
} from "@/schemas/finance.schema";

async function syncActualBudgetMinorTx(tx, tripId) {
  const agg = await tx.expense.aggregate({
    where: { tripId },
    _sum: { convertedAmount: true },
  });
  const actualMajor = normalizeDecimal(agg._sum.convertedAmount || 0);
  try {
    await tx.budget.updateMany({
      where: { tripId },
      data: { actualMinor: BigInt(majorToMinor(actualMajor)) },
    });
  } catch {
    // Non-fatal mirror sync
  }
  return actualMajor;
}

export const financeService = {
  async getBudget(tripId) {
    await requireTripAccess(tripId, "VIEWER");
    const stats = await budgetRepository.getBudgetWithStats(tripId);
    const totalSpentMinor = stats.expenses.reduce(
      (sum, e) => sum + (e.convertedAmountMinor || majorToMinor(e.convertedAmount)),
      0
    );
    const plannedMinor = stats.budget?.plannedMinor ?? stats.trip?.totalBudgetMinor ?? 0;

    return {
      ...stats,
      summary: {
        plannedMinor,
        plannedMajor: plannedMinor / 100,
        estimatedMinor: stats.trip?.estimatedTotalMinor ?? 0,
        estimatedMajor: (stats.trip?.estimatedTotalMinor ?? 0) / 100,
        actualMinor: totalSpentMinor,
        actualMajor: totalSpentMinor / 100,
        remainingMinor: plannedMinor - totalSpentMinor,
        remainingMajor: (plannedMinor - totalSpentMinor) / 100,
      },
    };
  },

  async updateBudget(tripId, userId, rawInput) {
    await requireTripAccess(tripId, "EDITOR");
    const parsed = budgetUpdateSchema.parse(rawInput);

    const updated = await budgetRepository.updateBudgetCategoriesOptimistic(
      tripId,
      parsed.expectedVersion,
      parsed
    );

    await recordAuditLog({
      tripId,
      userId,
      action: "BUDGET_UPDATED",
      entityType: "Budget",
      entityId: tripId,
      details: {
        totalBudget: parsed.totalBudget,
        categoryCount: parsed.categories?.length || 0,
      },
    });
    await publishTripEvent(tripId, "expenses.updated", { actorId: userId });

    return updated;
  },

  async listExpenses(tripId) {
    await requireTripAccess(tripId, "VIEWER");
    const stats = await budgetRepository.getBudgetWithStats(tripId);
    return stats.expenses;
  },

  async createExpense(tripId, userId, rawInput) {
    const { trip } = await requireTripAccess(tripId, "EDITOR");
    const data = expenseCreateSchema.parse(rawInput);

    const currency = data.currency || trip.currency;
    const exchangeRate = currency === trip.currency ? 1 : data.exchangeRate;
    if (exchangeRate === undefined) {
      throw new BadRequestError("Enter an exchange rate for this foreign currency.");
    }

    const amount = roundMoney(data.amount);
    const convertedAmount = roundMoney(mulMoney(amount, exchangeRate));
    if (convertedAmount < 0.01 || convertedAmount > 9_999_999_999.99) {
      throw new BadRequestError("Converted amount is outside the supported range.");
    }

    const participantIds = data.isShared ? data.participants.map((p) => p.userId) : [];
    if (new Set(participantIds).size !== participantIds.length) {
      throw new BadRequestError("Each expense participant can only be included once.");
    }
    await requireTripParticipants(trip, [data.paidById, ...participantIds]);

    let computedSplits;
    try {
      computedSplits = data.isShared
        ? calculateExpenseSplits({
            totalAmount: convertedAmount,
            splitMethod: data.splitMethod,
            participants: data.participants,
          })
        : [{ userId: data.paidById, owedAmount: convertedAmount, shareValue: 1 }];
    } catch (err) {
      throw new BadRequestError(err.message);
    }

    const expense = await prisma.$transaction(async (tx) => {
      const created = await tx.expense.create({
        data: {
          tripId,
          title: data.title,
          description: data.description || null,
          amount,
          amountMinor: BigInt(majorToMinor(amount)),
          currency,
          convertedAmount,
          convertedAmountMinor: BigInt(majorToMinor(convertedAmount)),
          baseCurrency: trip.currency,
          exchangeRate,
          rateDate: new Date(),
          category: data.category,
          paidById: data.paidById,
          createdById: userId,
          expenseDate: data.expenseDate ? new Date(data.expenseDate) : new Date(),
          receiptUrl: data.receiptUrl || null,
          splitMethod: data.splitMethod,
          isShared: data.isShared,
          splits: {
            create: computedSplits.map((s) => ({
              userId: s.userId,
              owedAmount: s.owedAmount,
              owedAmountMinor: BigInt(majorToMinor(s.owedAmount)),
              shareValue: s.shareValue,
            })),
          },
        },
        include: {
          paidBy: { select: { id: true, name: true, image: true } },
          splits: {
            include: { user: { select: { id: true, name: true, image: true } } },
          },
        },
      });

      await syncActualBudgetMinorTx(tx, tripId);
      return created;
    });

    await recordAuditLog({
      tripId,
      userId,
      action: "EXPENSE_CREATED",
      entityType: "Expense",
      entityId: expense.id,
      details: { title: expense.title, convertedAmount },
    });
    await publishTripEvent(tripId, "expenses.updated", { actorId: userId });

    return {
      ...expense,
      amount: normalizeDecimal(expense.amount),
      amountMinor: majorToMinor(expense.amount),
      convertedAmount: normalizeDecimal(expense.convertedAmount),
      convertedAmountMinor: majorToMinor(expense.convertedAmount),
      exchangeRate: Number(expense.exchangeRate),
      splits: expense.splits.map((s) => ({
        ...s,
        owedAmount: normalizeDecimal(s.owedAmount),
        owedAmountMinor: majorToMinor(s.owedAmount),
        shareValue: Number(s.shareValue),
      })),
    };
  },

  async updateExpense(tripId, expenseId, userId, rawInput) {
    const { trip } = await requireTripAccess(tripId, "EDITOR");
    const patch = expenseUpdateSchema.parse(rawInput);

    const existing = await prisma.expense.findFirst({
      where: { id: expenseId, tripId },
      include: { splits: true },
    });
    if (!existing) throw new NotFoundError("Expense not found.");

    const currency = patch.currency || existing.currency;
    const exchangeRate =
      currency === trip.currency ? 1 : patch.exchangeRate ?? Number(existing.exchangeRate);
    const amount = patch.amount !== undefined ? roundMoney(patch.amount) : Number(existing.amount);
    const convertedAmount = roundMoney(mulMoney(amount, exchangeRate));
    const isShared = patch.isShared !== undefined ? patch.isShared : existing.isShared;
    const paidById = patch.paidById || existing.paidById;
    const splitMethod = patch.splitMethod || existing.splitMethod;

    const participants =
      patch.participants ||
      existing.splits.map((s) => ({ userId: s.userId, value: Number(s.shareValue) }));
    const participantIds = isShared ? participants.map((p) => p.userId) : [];
    await requireTripParticipants(trip, [paidById, ...participantIds]);

    let computedSplits;
    try {
      computedSplits = isShared
        ? calculateExpenseSplits({
            totalAmount: convertedAmount,
            splitMethod,
            participants,
          })
        : [{ userId: paidById, owedAmount: convertedAmount, shareValue: 1 }];
    } catch (err) {
      throw new BadRequestError(err.message);
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.expenseSplit.deleteMany({ where: { expenseId } });
      const exp = await tx.expense.update({
        where: { id: expenseId },
        data: {
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.description !== undefined ? { description: patch.description } : {}),
          ...(patch.category !== undefined ? { category: patch.category } : {}),
          ...(patch.expenseDate !== undefined
            ? { expenseDate: new Date(patch.expenseDate) }
            : {}),
          ...(patch.receiptUrl !== undefined ? { receiptUrl: patch.receiptUrl } : {}),
          amount,
          amountMinor: BigInt(majorToMinor(amount)),
          currency,
          convertedAmount,
          convertedAmountMinor: BigInt(majorToMinor(convertedAmount)),
          exchangeRate,
          paidById,
          splitMethod,
          isShared,
          splits: {
            create: computedSplits.map((s) => ({
              userId: s.userId,
              owedAmount: s.owedAmount,
              owedAmountMinor: BigInt(majorToMinor(s.owedAmount)),
              shareValue: s.shareValue,
            })),
          },
        },
        include: {
          paidBy: { select: { id: true, name: true, image: true } },
          splits: {
            include: { user: { select: { id: true, name: true, image: true } } },
          },
        },
      });
      await syncActualBudgetMinorTx(tx, tripId);
      return exp;
    });

    await recordAuditLog({
      tripId,
      userId,
      action: "EXPENSE_UPDATED",
      entityType: "Expense",
      entityId: expenseId,
      details: { updatedFields: Object.keys(patch) },
    });
    await publishTripEvent(tripId, "expenses.updated", { actorId: userId });

    return {
      ...updated,
      amount: normalizeDecimal(updated.amount),
      convertedAmount: normalizeDecimal(updated.convertedAmount),
      exchangeRate: Number(updated.exchangeRate),
      splits: updated.splits.map((s) => ({
        ...s,
        owedAmount: normalizeDecimal(s.owedAmount),
        shareValue: Number(s.shareValue),
      })),
    };
  },

  async deleteExpense(tripId, expenseId, userId) {
    await requireTripAccess(tripId, "EDITOR");
    const existing = await prisma.expense.findFirst({ where: { id: expenseId, tripId } });
    if (!existing) throw new NotFoundError("Expense not found.");

    await prisma.$transaction(async (tx) => {
      await tx.expense.delete({ where: { id: expenseId } });
      await syncActualBudgetMinorTx(tx, tripId);
    });

    await recordAuditLog({
      tripId,
      userId,
      action: "EXPENSE_DELETED",
      entityType: "Expense",
      entityId: expenseId,
      details: { title: existing.title },
    });
    await publishTripEvent(tripId, "expenses.updated", { actorId: userId });

    return { deleted: true };
  },

  async getSettlements(tripId) {
    const { trip } = await requireTripAccess(tripId, "VIEWER");
    const [members, stats] = await Promise.all([
      prisma.tripMember.findMany({
        where: { tripId },
        include: { user: { select: { id: true, name: true, email: true, image: true } } },
      }),
      budgetRepository.getBudgetWithStats(tripId),
    ]);

    const memberBalances = computeMemberBalances({
      members,
      expenses: stats.expenses,
      settlements: stats.settlements,
    });
    const suggested = computeGreedySettlements(memberBalances);

    return {
      currency: trip.currency,
      balances: memberBalances,
      suggestedSettlements: suggested,
      settlements: stats.settlements,
    };
  },

  async createSettlement(tripId, userId, rawInput) {
    const { trip } = await requireTripAccess(tripId, "EDITOR");
    const input = settlementCreateSchema.parse(rawInput);

    if (input.fromUserId === input.toUserId) {
      throw new BadRequestError("Sender and recipient must be different members.");
    }
    await requireTripParticipants(trip, [input.fromUserId, input.toUserId]);

    const amount = roundMoney(input.amount);
    const created = await prisma.settlement.create({
      data: {
        tripId,
        fromUserId: input.fromUserId,
        toUserId: input.toUserId,
        amount,
        settledAmountMinor: BigInt(majorToMinor(amount)),
        currency: trip.currency,
        notes: input.notes || null,
      },
      include: {
        fromUser: { select: { id: true, name: true, image: true } },
        toUser: { select: { id: true, name: true, image: true } },
      },
    });

    await recordAuditLog({
      tripId,
      userId,
      action: "SETTLEMENT_CREATED",
      entityType: "Settlement",
      entityId: created.id,
      details: { amount, fromUserId: input.fromUserId, toUserId: input.toUserId },
    });
    await publishTripEvent(tripId, "expenses.updated", { actorId: userId });

    return { ...created, amount: normalizeDecimal(created.amount) };
  },

  async confirmSettlement(tripId, settlementId, userId) {
    const { trip } = await requireTripAccess(tripId, "VIEWER");
    const existing = await prisma.settlement.findFirst({ where: { id: settlementId, tripId } });
    if (!existing) throw new NotFoundError("Settlement not found.");

    if (userId !== existing.toUserId && userId !== trip.ownerId) {
      throw new AuthorizationError("Only the recipient or trip owner can confirm settlement.");
    }
    if (existing.status === "CONFIRMED") {
      return { ...existing, amount: normalizeDecimal(existing.amount) };
    }

    const res = await prisma.settlement.updateMany({
      where: { id: settlementId, tripId, status: "PENDING" },
      data: { status: "CONFIRMED", settledAt: new Date(), confirmedById: userId },
    });
    if (res.count === 0) {
      throw new ConflictError("Settlement status changed concurrently.");
    }

    const updated = await prisma.settlement.findUnique({ where: { id: settlementId } });
    await recordAuditLog({
      tripId,
      userId,
      action: "SETTLEMENT_CONFIRMED",
      entityType: "Settlement",
      entityId: settlementId,
    });
    await publishTripEvent(tripId, "expenses.updated", { actorId: userId });

    return { ...updated, amount: normalizeDecimal(updated.amount) };
  },

  async deleteSettlement(tripId, settlementId, userId) {
    const { trip } = await requireTripAccess(tripId, "EDITOR");
    const existing = await prisma.settlement.findFirst({ where: { id: settlementId, tripId } });
    if (!existing) throw new NotFoundError("Settlement not found.");

    if (existing.status === "CONFIRMED" && userId !== trip.ownerId) {
      throw new AuthorizationError("Only the trip owner can delete a confirmed settlement.");
    }

    await prisma.settlement.delete({ where: { id: settlementId } });
    await recordAuditLog({
      tripId,
      userId,
      action: "SETTLEMENT_DELETED",
      entityType: "Settlement",
      entityId: settlementId,
    });
    await publishTripEvent(tripId, "expenses.updated", { actorId: userId });

    return { deleted: true };
  },
};
