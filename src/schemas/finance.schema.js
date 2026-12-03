import { z } from "zod";
import { BUDGET_CATEGORIES } from "@/lib/constants";
import { optionalSafeExternalUrlSchema } from "@/server/security/url-validator";

const budgetCatEnum = z.enum(BUDGET_CATEGORIES.map((c) => c.value));

export const budgetUpdateSchema = z.object({
  totalBudget: z.coerce.number().positive().optional(),
  expectedVersion: z.number().int().optional(),
  categories: z
    .array(
      z.object({
        category: budgetCatEnum,
        allocatedAmount: z.coerce.number().nonnegative(),
        warningThreshold: z.coerce.number().int().min(10).max(100).optional().default(80),
      })
    )
    .optional(),
});

export const expenseCreateSchema = z.object({
  title: z.string().trim().min(2, "Expense title is required").max(160),
  description: z.string().max(400).nullable().optional(),
  amount: z.coerce
    .number()
    .finite()
    .min(0.01, "Amount must be at least 0.01")
    .max(9_999_999_999.99),
  currency: z.string().min(3).max(5).optional(),
  exchangeRate: z.coerce.number().finite().min(0.00000001).max(9_999_999_999.999).optional(),
  category: budgetCatEnum.default("MISCELLANEOUS"),
  paidById: z.string().min(1),
  expenseDate: z
    .string()
    .refine((value) => Number.isFinite(Date.parse(value)), "Enter a valid expense date.")
    .optional(),
  receiptUrl: optionalSafeExternalUrlSchema,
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

export const expenseUpdateSchema = expenseCreateSchema.partial().extend({
  title: z.string().trim().min(2).max(160).optional(),
});

export const settlementCreateSchema = z.object({
  fromUserId: z.string().min(1),
  toUserId: z.string().min(1),
  amount: z.coerce.number().finite().min(0.01).max(9_999_999_999.99),
  confirmImmediately: z.boolean().optional().default(false),
  notes: z.string().max(400).nullable().optional(),
});
