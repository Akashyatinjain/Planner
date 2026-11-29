import { prisma } from "@/lib/db";
import { ConflictError } from "@/lib/errors";
import { majorToMinor, normalizeBigInt, normalizeDecimal } from "./base";

export const budgetRepository = {
  async getBudgetWithStats(tripId) {
    const [trip, budget, categories, expenses, settlements] = await Promise.all([
      prisma.trip.findUnique({
        where: { id: tripId },
        select: {
          id: true,
          currency: true,
          totalBudget: true,
          totalBudgetMinor: true,
          estimatedTotalCost: true,
          estimatedTotalMinor: true,
          isPerPersonBudget: true,
          adultsCount: true,
          childrenCount: true,
          durationDays: true,
          version: true,
        },
      }),
      prisma.budget.findUnique({ where: { tripId } }),
      prisma.budgetCategory.findMany({ where: { tripId }, orderBy: { category: "asc" } }),
      prisma.expense.findMany({
        where: { tripId },
        orderBy: { expenseDate: "desc" },
        include: {
          paidBy: { select: { id: true, name: true, email: true, image: true } },
          splits: {
            include: { user: { select: { id: true, name: true, email: true, image: true } } },
          },
        },
      }),
      prisma.settlement.findMany({
        where: { tripId },
        orderBy: { createdAt: "desc" },
        include: {
          fromUser: { select: { id: true, name: true, email: true, image: true } },
          toUser: { select: { id: true, name: true, email: true, image: true } },
        },
      }),
    ]);

    return {
      trip: trip
        ? {
            ...trip,
            totalBudget: normalizeDecimal(trip.totalBudget),
            totalBudgetMinor: normalizeBigInt(trip.totalBudgetMinor) || majorToMinor(trip.totalBudget),
            estimatedTotalCost: normalizeDecimal(trip.estimatedTotalCost),
            estimatedTotalMinor:
              normalizeBigInt(trip.estimatedTotalMinor) || majorToMinor(trip.estimatedTotalCost),
          }
        : null,
      budget: budget
        ? {
            ...budget,
            plannedMinor: normalizeBigInt(budget.plannedMinor),
            estimatedMinor: normalizeBigInt(budget.estimatedMinor),
            actualMinor: normalizeBigInt(budget.actualMinor),
          }
        : null,
      categories: categories.map((c) => ({
        ...c,
        allocatedAmount: normalizeDecimal(c.allocatedAmount),
        allocatedMinor: normalizeBigInt(c.allocatedMinor) || majorToMinor(c.allocatedAmount),
      })),
      expenses: expenses.map((e) => ({
        ...e,
        amount: normalizeDecimal(e.amount),
        amountMinor: normalizeBigInt(e.amountMinor) || majorToMinor(e.amount),
        convertedAmount: normalizeDecimal(e.convertedAmount),
        convertedAmountMinor:
          normalizeBigInt(e.convertedAmountMinor) || majorToMinor(e.convertedAmount),
        exchangeRate: Number(e.exchangeRate),
        splits: e.splits.map((s) => ({
          ...s,
          owedAmount: normalizeDecimal(s.owedAmount),
          owedAmountMinor: normalizeBigInt(s.owedAmountMinor) || majorToMinor(s.owedAmount),
          shareValue: Number(s.shareValue),
        })),
      })),
      settlements: settlements.map((s) => ({
        ...s,
        amount: normalizeDecimal(s.amount),
        settledAmountMinor: normalizeBigInt(s.settledAmountMinor) || majorToMinor(s.amount),
      })),
    };
  },

  async updateBudgetCategoriesOptimistic(tripId, expectedVersion, { totalBudget, categories }) {
    return prisma.$transaction(async (tx) => {
      if (expectedVersion !== undefined && expectedVersion !== null) {
        const res = await tx.trip.updateMany({
          where: { id: tripId, version: Number(expectedVersion) },
          data: {
            ...(totalBudget !== undefined
              ? {
                  totalBudget,
                  totalBudgetMinor: BigInt(majorToMinor(totalBudget)),
                }
              : {}),
            version: { increment: 1 },
          },
        });
        if (res.count === 0) {
          throw new ConflictError("Budget changed concurrently. Refresh and retry.");
        }
      } else {
        await tx.trip.update({
          where: { id: tripId },
          data: {
            ...(totalBudget !== undefined
              ? {
                  totalBudget,
                  totalBudgetMinor: BigInt(majorToMinor(totalBudget)),
                }
              : {}),
            version: { increment: 1 },
          },
        });
      }

      const budget = await tx.budget.upsert({
        where: { tripId },
        update: {
          ...(totalBudget !== undefined
            ? { plannedMinor: BigInt(majorToMinor(totalBudget)) }
            : {}),
          version: { increment: 1 },
        },
        create: {
          tripId,
          plannedMinor: BigInt(majorToMinor(totalBudget || 0)),
        },
      });

      if (Array.isArray(categories)) {
        for (const cat of categories) {
          const allocatedMinor = BigInt(majorToMinor(cat.allocatedAmount));
          await tx.budgetCategory.upsert({
            where: {
              tripId_category: {
                tripId,
                category: cat.category,
              },
            },
            update: {
              budgetId: budget.id,
              allocatedAmount: cat.allocatedAmount,
              allocatedMinor,
              ...(cat.warningThreshold !== undefined
                ? { warningThreshold: cat.warningThreshold }
                : {}),
            },
            create: {
              tripId,
              budgetId: budget.id,
              category: cat.category,
              allocatedAmount: cat.allocatedAmount,
              allocatedMinor,
              warningThreshold: cat.warningThreshold ?? 80,
            },
          });
        }
      }

      return this.getBudgetWithStats(tripId);
    });
  },
};
