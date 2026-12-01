import Decimal from "decimal.js";
import { CURRENCIES } from "./constants";

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

/**
 * Safely convert any numeric/string/Prisma Decimal input into a Decimal instance.
 */
export function toDecimal(value) {
  if (value instanceof Decimal) return value;
  if (value === null || value === undefined || value === "") return new Decimal(0);
  try {
    return new Decimal(String(value));
  } catch {
    return new Decimal(0);
  }
}

export function roundMoney(value) {
  return toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

export function toMoneyString(value) {
  return toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function addMoney(a, b) {
  return toDecimal(a).plus(toDecimal(b)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function subMoney(a, b) {
  return toDecimal(a).minus(toDecimal(b)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function mulMoney(a, b) {
  return toDecimal(a).times(toDecimal(b)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function divMoney(a, b) {
  const divisor = toDecimal(b);
  if (divisor.isZero()) return new Decimal(0);
  return toDecimal(a).dividedBy(divisor).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function sumMoney(values) {
  return values.reduce((acc, val) => acc.plus(toDecimal(val)), new Decimal(0)).toDecimalPlaces(2);
}

/**
 * Split a monetary amount across N participants with penny/paise-accurate remainder allocation
 * so the returned array always sums exactly to the original amount.
 */
export function allocateEqually(total, count) {
  if (!count || count <= 0) return [];
  const totalCents = toDecimal(total).times(100).round().toNumber();
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents - baseCents * count;

  return Array.from({ length: count }, (_, idx) => {
    const cents = baseCents + (idx < remainder ? 1 : 0);
    return new Decimal(cents).dividedBy(100).toDecimalPlaces(2).toNumber();
  });
}

/**
 * Format monetary value using currency symbol and localized thousands separators.
 */
export function formatMoney(amount, currency = "INR") {
  const num = roundMoney(amount);
  const found = CURRENCIES.find((c) => c.code === currency);
  const symbol = found ? found.symbol : `${currency} `;
  const locale = currency === "INR" ? "en-IN" : "en-US";
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(num));
  return `${num < 0 ? "-" : ""}${symbol}${formatted}`;
}

export function isActivityCostUnknown(activity) {
  return Number(activity.estimatedCost || 0) === 0 &&
    !["ACCOMMODATION", "FOOD", "TRANSPORTATION"].includes(activity.activityType) &&
    !/^(public visit allowance|browsing allowance|unpriced flexible time|free admission)/i.test(activity.costBasis || "");
}
