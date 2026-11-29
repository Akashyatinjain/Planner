import { z } from "zod";
import { ValidationError } from "@/lib/errors";

const PRIVATE_HOSTNAME_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^0\.0\.0\.0$/,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^\[?::1\]?$/i,
  /^\[?fe80:/i,
  /^\[?fc00:/i,
  /^\[?fd00:/i,
  /\.local$/i,
  /\.internal$/i,
];

/**
 * Check whether an external URL uses HTTPS (or localhost HTTP in development) and
 * rejects dangerous schemes (`javascript:`, `file:`, `data:`) and private/metadata IPs.
 * @param {string} rawUrl
 * @param {{ allowHttpLocalhost?: boolean }} [options]
 * @returns {string}
 */
export function assertSafeExternalUrl(rawUrl, options = {}) {
  const { allowHttpLocalhost = process.env.NODE_ENV !== "production" } = options;
  let parsed;
  try {
    parsed = new URL(String(rawUrl).trim());
  } catch {
    throw new ValidationError("Invalid URL format.");
  }

  const isLocalhost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  const isAllowedProtocol =
    parsed.protocol === "https:" ||
    (allowHttpLocalhost && isLocalhost && parsed.protocol === "http:");

  if (!isAllowedProtocol) {
    throw new ValidationError("Only HTTPS URLs are permitted.");
  }

  if (parsed.username || parsed.password) {
    throw new ValidationError("Embedded credentials in URLs are not permitted.");
  }

  const host = parsed.hostname.toLowerCase();
  const blockedPrivate = PRIVATE_HOSTNAME_PATTERNS.some((re) => re.test(host));
  if (blockedPrivate && !(allowHttpLocalhost && isLocalhost)) {
    throw new ValidationError("Private or internal network URLs are not permitted.");
  }

  return parsed.toString();
}

/**
 * Safe URL predicate suitable for Zod refinements.
 */
export function isSafeExternalUrl(value) {
  try {
    assertSafeExternalUrl(value);
    return true;
  } catch {
    return false;
  }
}

export const safeExternalUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(isSafeExternalUrl, "Must be a valid public HTTPS URL");

export const optionalSafeExternalUrlSchema = z
  .union([safeExternalUrlSchema, z.literal(""), z.null()])
  .optional()
  .transform((val) => (val === "" ? null : val));
