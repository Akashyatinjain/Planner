import { describe, it, expect } from "vitest";
import {
  calculateExpenseSplits,
  computeMemberBalances,
  computeGreedySettlements,
} from "@/lib/expense-splitting";

describe("expense splitting & greedy settlement engine", () => {
  const members = [
    { userId: "u1", user: { name: "Alice" } },
    { userId: "u2", user: { name: "Bob" } },
    { userId: "u3", user: { name: "Charlie" } },
  ];

  it("splits equally with penny remainder accuracy", () => {
    const splits = calculateExpenseSplits({
      totalAmount: 1000,
      splitMethod: "EQUAL",
      participants: [{ userId: "u1" }, { userId: "u2" }, { userId: "u3" }],
    });
    expect(splits.map((s) => s.owedAmount)).toEqual([333.34, 333.33, 333.33]);
  });

  it("validates EXACT splits match total amount", () => {
    expect(() =>
      calculateExpenseSplits({
        totalAmount: 500,
        splitMethod: "EXACT",
        participants: [
          { userId: "u1", value: 200 },
          { userId: "u2", value: 200 },
        ],
      })
    ).toThrow(/must add up/);

    const valid = calculateExpenseSplits({
      totalAmount: 500,
      splitMethod: "EXACT",
      participants: [
        { userId: "u1", value: 300 },
        { userId: "u2", value: 200 },
      ],
    });
    expect(valid[0].owedAmount).toBe(300);
  });

  it("supports PERCENTAGE and SHARES split methods", () => {
    const pctSplits = calculateExpenseSplits({
      totalAmount: 1000,
      splitMethod: "PERCENTAGE",
      participants: [
        { userId: "u1", value: 60 },
        { userId: "u2", value: 40 },
      ],
    });
    expect(pctSplits.map((s) => s.owedAmount)).toEqual([600, 400]);

    const shareSplits = calculateExpenseSplits({
      totalAmount: 900,
      splitMethod: "SHARES",
      participants: [
        { userId: "u1", value: 2 },
        { userId: "u2", value: 1 },
      ],
    });
    expect(shareSplits.map((s) => s.owedAmount)).toEqual([600, 300]);
  });

  it("never allocates negative or extra paise when multiple weights round up", () => {
    const participants = Array.from({ length: 6 }, (_, index) => ({ userId: String(index), value: 1 }));
    const splits = calculateExpenseSplits({ totalAmount: 0.03, splitMethod: "SHARES", participants });
    expect(splits.map((split) => split.owedAmount)).toEqual([0.01, 0.01, 0.01, 0, 0, 0]);
    expect(() => calculateExpenseSplits({
      totalAmount: 1, splitMethod: "EXACT", participants: [{ userId: "a", value: 0.99 }],
    })).toThrow(/must add up/);
  });

  it("computes net balances and minimal greedy settlements", () => {
    const expenses = [
      {
        paidById: "u1",
        convertedAmount: 3000,
        isShared: true,
        splits: [
          { userId: "u1", owedAmount: 1000 },
          { userId: "u2", owedAmount: 1000 },
          { userId: "u3", owedAmount: 1000 },
        ],
      },
      {
        paidById: "u2",
        convertedAmount: 600,
        isShared: true,
        splits: [
          { userId: "u1", owedAmount: 200 },
          { userId: "u2", owedAmount: 200 },
          { userId: "u3", owedAmount: 200 },
        ],
      },
    ];

    const balances = computeMemberBalances({ members, expenses, settlements: [] });
    // u1 paid 3000, owed 1200 => +1800
    // u2 paid 600, owed 1200 => -600
    // u3 paid 0, owed 1200 => -1200
    expect(balances.find((b) => b.userId === "u1").netBalance).toBe(1800);
    expect(balances.find((b) => b.userId === "u2").netBalance).toBe(-600);
    expect(balances.find((b) => b.userId === "u3").netBalance).toBe(-1200);

    const suggestions = computeGreedySettlements(balances);
    expect(suggestions).toEqual([
      {
        fromUserId: "u3",
        fromName: "Charlie",
        toUserId: "u1",
        toName: "Alice",
        amount: 1200,
      },
      {
        fromUserId: "u2",
        fromName: "Bob",
        toUserId: "u1",
        toName: "Alice",
        amount: 600,
      },
    ]);
  });
});
