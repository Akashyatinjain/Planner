import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merge Tailwind CSS classes cleanly without conflicting overrides.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/**
 * Create a URL-safe slug from text.
 */
export function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Format dates safely for display.
 */
export function formatDateRange(startDate, endDate) {
  if (!startDate) return "";
  const start = new Date(startDate);
  if (!Number.isFinite(start.getTime())) return "";
  const end = endDate ? new Date(endDate) : null;
  const opts = { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" };
  if (!end || !Number.isFinite(end.getTime()) || start.toISOString().slice(0, 10) === end.toISOString().slice(0, 10)) {
    return start.toLocaleDateString("en-US", opts);
  }
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const startStr = start.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  return `${startStr} – ${end.toLocaleDateString("en-US", opts)}`;
}

/**
 * Calculate inclusive day count between two dates.
 */
export function calculateDurationDays(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  start.setUTCHours(0, 0, 0, 0);
  end.setUTCHours(0, 0, 0, 0);
  const diffMs = end.getTime() - start.getTime();
  return Number.isFinite(diffMs) ? Math.max(1, diffMs / 86_400_000 + 1) : 1;
}

/**
 * Safe initials extractor for user avatars.
 */
export function getInitials(name) {
  if (!name) return "TC";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
