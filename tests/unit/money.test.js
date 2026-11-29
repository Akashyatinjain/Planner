import { describe, it, expect } from "vitest";
import { allocateEqually, addMoney, subMoney, formatMoney, roundMoney } from "@/lib/money";

describe("money utilities (decimal-safe)", () => {
  it("avoids floating point drift on 0.1 + 0.2", () => {
    expect(addMoney(0.1, 0.2).toNumber()).toBe(0.3);
    expect(subMoney(100.1, 0.2).toNumber()).toBe(99.9);
  });

  it("allocates odd totals across N participants with exact penny conservation", () => {
    const splits = allocateEqually(100, 3);
    expect(splits).toEqual([33.34, 33.33, 33.33]);
    expect(roundMoney(splits.reduce((a, b) => a + b, 0))).toBe(100);
  });

  it("formats INR and USD currency cleanly", () => {
    expect(formatMoney(1500, "INR")).toBe("₹1,500");
    expect(formatMoney(42.5, "USD")).toBe("$42.50");
  });
});
