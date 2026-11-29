import { describe, it, expect } from "vitest";
import Decimal from "decimal.js";
import {
  majorToMinor,
  minorToMajor,
  normalizeBigInt,
  normalizeDecimal,
} from "@/server/repositories/base";

describe("Phase 2 Repository Minor Unit & DTO Normalization", () => {
  it("converts major currency values accurately into minor integer units without floating-point drift", () => {
    expect(majorToMinor(19.99)).toBe(1999);
    expect(majorToMinor("1234.567")).toBe(123457);
    expect(majorToMinor(0)).toBe(0);
    expect(majorToMinor(null)).toBe(0);
    expect(minorToMajor(BigInt(25050))).toBe(250.5);
    expect(minorToMajor(100)).toBe(1);
  });

  it("normalizes Prisma BigInt and Decimal values safely into JSON-safe numbers", () => {
    expect(normalizeBigInt(BigInt(9007199))).toBe(9007199);
    expect(normalizeBigInt(null)).toBe(0);
    expect(normalizeDecimal(new Decimal("4500.345"))).toBe(4500.35);
    expect(JSON.stringify({ minor: normalizeBigInt(BigInt(4200)) })).toBe('{"minor":4200}');
  });
});
