import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { BUDGET_CATEGORIES } from "@/lib/constants";
import { roundMoney } from "@/lib/money";

const updateBudgetSchema = z.object({
  totalBudget: z.coerce.number().positive().optional(),
  categories: z
    .array(
      z.object({
        category: z.enum(BUDGET_CATEGORIES.map((c) => c.value)),
        allocatedAmount: z.coerce.number().nonnegative(),
        warningThreshold: z.coerce.number().int().min(10).max(100).optional().default(80),
      })
    )
    .optional(),
});

export async function GET(_request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "VIEWER");

    const [categories, expenses, activities] = await Promise.all([
      prisma.budgetCategory.findMany({ where: { tripId } }),
      prisma.expense.findMany({
        where: { tripId },
        select: { category: true, convertedAmount: true, expenseDate: true, paidById: true },
      }),
      prisma.activity.findMany({
        where: { tripId },
        select: { activityType: true, estimatedCost: true },
      }),
    ]);

    return apiSuccess({
      categories: categories.map((c) => ({
        ...c,
        allocatedAmount: Number(c.allocatedAmount),
      })),
      expenses: expenses.map((e) => ({
        ...e,
        convertedAmount: Number(e.convertedAmount),
      })),
      estimatedActivitiesTotal: roundMoney(
        activities.reduce((acc, a) => acc + Number(a.estimatedCost), 0)
      ),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "EDITOR");
    const body = await readJson(request);
    const parsed = updateBudgetSchema.parse(body);

    await prisma.$transaction(async (tx) => {
      if (parsed.totalBudget !== undefined) {
        await tx.trip.update({
          where: { id: tripId },
          data: { totalBudget: parsed.totalBudget, version: { increment: 1 } },
        });
      }

      if (parsed.categories) {
        for (const cat of parsed.categories) {
          await tx.budgetCategory.upsert({
            where: {
              tripId_category: {
                tripId,
                category: cat.category,
              },
            },
            update: {
              allocatedAmount: cat.allocatedAmount,
              warningThreshold: cat.warningThreshold,
            },
            create: {
              tripId,
              category: cat.category,
              allocatedAmount: cat.allocatedAmount,
              warningThreshold: cat.warningThreshold,
            },
          });
        }
      }
    });

    return apiSuccess({ updated: true });
  } catch (error) {
    return handleApiError(error);
  }
}
