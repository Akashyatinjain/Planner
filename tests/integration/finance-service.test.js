import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockTx, mockPrisma } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    expense: {
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      aggregate: vi.fn(async () => ({ _sum: { convertedAmount: 1000 } })),
    },
    expenseSplit: {
      deleteMany: vi.fn(),
    },
    budget: {
      upsert: vi.fn(),
    },
  };
  return {
    mockTx: tx,
    mockPrisma: {
      $transaction: vi.fn(async (cb) => cb(tx)),
      expense: {
        findFirst: vi.fn(),
      },
      settlement: {
        findFirst: vi.fn(),
        delete: vi.fn(),
      },
      tripMember: {
        findMany: vi.fn(async () => [
          { userId: "u1", user: { id: "u1", name: "Alice" } },
          { userId: "u2", user: { id: "u2", name: "Bob" } },
        ]),
      },
    },
  };
});

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/authorization", () => ({
  requireTripAccess: vi.fn(async () => ({
    user: { id: "u1" },
    role: "OWNER",
    trip: { id: "t1", ownerId: "u1", currency: "INR" },
  })),
  requireTripParticipants: vi.fn(async () => undefined),
}));
vi.mock("@/lib/audit", () => ({ recordAuditLog: vi.fn(async () => null) }));
vi.mock("@/lib/realtime", () => ({ publishTripEvent: vi.fn(async () => null) }));
vi.mock("@/server/repositories/budget.repository", () => ({
  budgetRepository: {
    getBudgetWithStats: vi.fn(async () => ({ expenses: [], categories: [], settlements: [] })),
    updateBudgetCategoriesOptimistic: vi.fn(async () => ({ updated: true })),
  },
}));

import { financeService } from "@/server/services/finance.service";

describe("Integration: Finance, Minor-Unit Expenses & Settlements", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks unsafe receipt URLs and computes penny-exact equal splits in minor units", async () => {
    await expect(
      financeService.createExpense("t1", "u1", {
        title: "Dinner",
        amount: 100,
        paidById: "u1",
        receiptUrl: "javascript:alert(1)",
        participants: [{ userId: "u1" }, { userId: "u2" }],
      })
    ).rejects.toThrow();

    mockTx.expense.create.mockResolvedValue({
      id: "e1",
      title: "Hotel Taxi",
      amount: 100,
      convertedAmount: 100,
      exchangeRate: 1,
      splits: [
        { userId: "u1", owedAmount: 33.34, shareValue: 1 },
        { userId: "u2", owedAmount: 33.33, shareValue: 1 },
        { userId: "u3", owedAmount: 33.33, shareValue: 1 },
      ],
    });

    const created = await financeService.createExpense("t1", "u1", {
      title: "Hotel Taxi",
      amount: 100,
      paidById: "u1",
      splitMethod: "EQUAL",
      participants: [{ userId: "u1" }, { userId: "u2" }, { userId: "u3" }],
    });

    expect(created.amountMinor).toBe(10000);
    expect(mockTx.expense.create).toHaveBeenCalledTimes(1);
    const createData = mockTx.expense.create.mock.calls[0][0].data;
    expect(createData.splits.create.map((s) => Number(s.owedAmountMinor))).toEqual([3334, 3333, 3333]);
  });

  it("supports updating an existing expense cleanly and deleting pending settlements", async () => {
    mockPrisma.expense.findFirst.mockResolvedValue({
      id: "e1",
      tripId: "t1",
      currency: "INR",
      exchangeRate: 1,
      amount: 100,
      isShared: true,
      paidById: "u1",
      splitMethod: "EQUAL",
      splits: [{ userId: "u1", shareValue: 1 }, { userId: "u2", shareValue: 1 }],
    });
    mockTx.expense.update.mockResolvedValue({
      id: "e1",
      title: "Updated Cab Fare",
      amount: 120,
      convertedAmount: 120,
      amountMinor: 12000n,
      convertedAmountMinor: 12000n,
      exchangeRate: 1,
      splits: [
        { userId: "u1", owedAmount: 60, owedAmountMinor: 6000n, shareValue: 1 },
        { userId: "u2", owedAmount: 60, owedAmountMinor: 6000n, shareValue: 1 },
      ],
    });

    const updated = await financeService.updateExpense("t1", "e1", "u1", {
      title: "Updated Cab Fare",
      amount: 120,
    });
    expect(updated.title).toBe("Updated Cab Fare");
    expect(updated.convertedAmount).toBe(120);
    expect(JSON.parse(JSON.stringify(updated)).splits[0].owedAmountMinor).toBe(6000);

    mockPrisma.settlement.findFirst.mockResolvedValue({
      id: "s1",
      tripId: "t1",
      status: "PENDING",
    });
    const del = await financeService.deleteSettlement("t1", "s1", "u1");
    expect(del.deleted).toBe(true);

    const settlementsView = await financeService.getSettlements("t1");
    expect(settlementsView.balances).toHaveLength(2);
    expect(Array.isArray(settlementsView.suggestedSettlements)).toBe(true);
  });
});
