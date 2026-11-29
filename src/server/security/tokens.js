import crypto from "crypto";

/**
 * Generate a cryptographically random URL-safe hex token and its SHA-256 database hash.
 * Raw tokens should never be persisted directly in the database.
 * @param {number} [bytes=32]
 * @returns {{ rawToken: string, tokenHash: string, tokenPrefix: string }}
 */
export function generateSecureToken(bytes = 32) {
  const rawToken = crypto.randomBytes(bytes).toString("hex");
  const tokenHash = hashToken(rawToken);
  return {
    rawToken,
    tokenHash,
    tokenPrefix: rawToken.slice(0, 8),
  };
}

/**
 * Hash an opaque token using SHA-256 hex digest.
 * @param {string} rawToken
 * @returns {string}
 */
export function hashToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken || "")).digest("hex");
}

/**
 * Constant-time equality comparison for equal-length hex digests.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function timingSafeTokenEqual(a, b) {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Validate redirect paths so open redirects to external hosts are prevented.
 * @param {string | null | undefined} target
 * @param {string} [fallback="/dashboard"]
 * @returns {string}
 */
export function safeRedirectPath(target, fallback = "/dashboard") {
  if (!target || typeof target !== "string") return fallback;
  const trimmed = target.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  if (/[\r\n]/.test(trimmed)) return fallback;
  return trimmed;
}
