import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess, requireTripParticipants } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { BUDGET_CATEGORIES } from "@/lib/constants";
import { calculateExpenseSplits } from "@/lib/expense-splitting";
import { mulMoney, roundMoney } from "@/lib/money";
import { recordAuditLog } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";

const expenseSchema = z.object({
  title: z.string().trim().min(2, "Expense title is required").max(160),
  description: z.string().max(400).optional(),
  amount: z.coerce.number().finite().min(0.01, "Amount must be at least 0.01").max(9_999_999_999.99),
  currency: z.string().min(3).max(5).optional(),
  exchangeRate: z.coerce.number().finite().min(0.00000001).max(9_999_999_999.999).optional(),
  category: z.enum(BUDGET_CATEGORIES.map((c) => c.value)).default("MISCELLANEOUS"),
  paidById: z.string().min(1),
  expenseDate: z.string().refine((value) => Number.isFinite(Date.parse(value)), "Enter a valid expense date.").optional(),
  receiptUrl: z.string().url().nullable().optional(),
  splitMethod: z.enum(["EQUAL", "EXACT", "PERCENTAGE", "SHARES"]).default("EQUAL"),
  isShared: z.boolean().default(true),
  participants: z
    .array(
      z.object({
        userId: z.string(),
        value: z.coerce.number().nonnegative().optional(),
      })
    )
    .min(1),
});

export async function GET(_request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "VIEWER");

    const expenses = await prisma.expense.findMany({
      where: { tripId },
      orderBy: { expenseDate: "desc" },
      include: {
        paidBy: { select: { id: true, name: true, image: true } },
        splits: {
          include: { user: { select: { id: true, name: true, image: true } } },
        },
      },
    });

    return apiSuccess({
      expenses: expenses.map((e) => ({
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
    const data = expenseSchema.parse(body);

    const currency = data.currency || trip.currency;
    const exchangeRate = currency === trip.currency ? 1 : data.exchangeRate;
    if (exchangeRate === undefined) return apiError("Enter an exchange rate for this currency.", 422);
    const amount = roundMoney(data.amount);
    const convertedAmount = roundMoney(mulMoney(amount, exchangeRate));
    if (convertedAmount < 0.01 || convertedAmount > 9_999_999_999.99) {
      return apiError("Converted amount is outside the supported range.", 422);
    }
    const participantIds = data.isShared ? data.participants.map(({ userId }) => userId) : [];
    if (new Set(participantIds).size !== participantIds.length) {
      return apiError("Each expense participant can only be included once.", 422);
    }
    await requireTripParticipants(trip, [data.paidById, ...participantIds]);

    let computedSplits = [];
    try {
      computedSplits = data.isShared
        ? calculateExpenseSplits({
            totalAmount: convertedAmount,
            splitMethod: data.splitMethod,
            participants: data.participants,
          })
        : [
            {
              userId: data.paidById,
              owedAmount: convertedAmount,
              shareValue: 1,
            },
          ];
    } catch (splitErr) {
      return apiError(splitErr.message, 400);
    }

    const expense = await prisma.expense.create({
      data: {
        tripId,
        title: data.title,
        description: data.description || null,
        amount,
        currency,
        convertedAmount,
        baseCurrency: trip.currency,
        exchangeRate,
        rateDate: new Date(),
        category: data.category,
        paidById: data.paidById,
        createdById: user.id,
        expenseDate: data.expenseDate ? new Date(data.expenseDate) : new Date(),
        receiptUrl: data.receiptUrl || null,
        splitMethod: data.splitMethod,
        isShared: data.isShared,
        splits: {
          create: computedSplits.map((s) => ({
            userId: s.userId,
            owedAmount: s.owedAmount,
            shareValue: s.shareValue,
          })),
        },
      },
      include: {
        paidBy: { select: { id: true, name: true, image: true } },
        splits: { include: { user: { select: { id: true, name: true, image: true } } } },
      },
    });

    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "EXPENSE_CREATED",
      entityType: "Expense",
      entityId: expense.id,
      details: { title: expense.title, convertedAmount, currency: trip.currency },
    });
    await publishTripEvent(tripId, "expenses.updated", { actorId: user.id });

    return apiSuccess(
      {
        expense: {
          ...expense,
          amount: Number(expense.amount),
          convertedAmount: Number(expense.convertedAmount),
          exchangeRate: Number(expense.exchangeRate),
          splits: expense.splits.map((s) => ({
            ...s,
            owedAmount: Number(s.owedAmount),
            shareValue: Number(s.shareValue),
          })),
        },
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
