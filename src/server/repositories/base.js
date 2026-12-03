import Decimal from "decimal.js";
import { prisma } from "@/lib/db";

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export async function lockTripWrites(tx, tripId) {
  await tx.$queryRaw`SELECT "id" FROM "Trip" WHERE "id" = ${tripId} FOR NO KEY UPDATE`;
}

/**
 * Execute work inside a PostgreSQL transaction with configurable timeout.
 * @template T
 * @param {(tx: import('@prisma/client').PrismaClient) => Promise<T>} fn
 * @param {{ maxWait?: number, timeout?: number }} [options]
 * @returns {Promise<T>}
 */
export async function withTransaction(fn, options = { maxWait: 5000, timeout: 30000 }) {
  return prisma.$transaction((tx) => fn(tx), options);
}

/**
 * Convert decimal major units (e.g., rupees/dollars) into integer minor units (paise/cents).
 * @param {number | string | Decimal | null | undefined} majorAmount
 * @returns {number}
 */
export function majorToMinor(majorAmount) {
  if (majorAmount === null || majorAmount === undefined || majorAmount === "") return 0;
  try {
    return new Decimal(String(majorAmount))
      .times(100)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .toNumber();
  } catch {
    return 0;
  }
}

/**
 * Convert minor units (BigInt/number) safely into rounded major currency float with 2dp.
 * @param {bigint | number | string | null | undefined} minorAmount
 * @returns {number}
 */
export function minorToMajor(minorAmount) {
  if (minorAmount === null || minorAmount === undefined) return 0;
  return new Decimal(String(minorAmount))
    .dividedBy(100)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    .toNumber();
}

/**
 * Safely serialize Prisma BigInt minor columns to plain JS Numbers for JSON API DTOs.
 * @param {bigint | number | null | undefined} val
 * @returns {number}
 */
export function normalizeBigInt(val) {
  if (val === null || val === undefined) return 0;
  return typeof val === "bigint" ? Number(val) : Number(val || 0);
}

/**
 * Safely serialize Prisma Decimal fields to JS Numbers.
 * @param {unknown} val
 * @returns {number}
 */
export function normalizeDecimal(val) {
  if (val === null || val === undefined) return 0;
  return new Decimal(String(val)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}
