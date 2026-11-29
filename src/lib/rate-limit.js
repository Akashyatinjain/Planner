import { redis } from "./redis";

const globalForRateLimit = globalThis;
if (!globalForRateLimit.__rateLimitMemory) {
  globalForRateLimit.__rateLimitMemory = new Map();
}
const memoryStore = globalForRateLimit.__rateLimitMemory;

/**
 * Fixed-window rate limiter backed by Redis with an automatic in-memory fallback.
 * @param {string} identifier Unique key (e.g., IP or userId + route)
 * @param {number} limit Max requests allowed in window
 * @param {number} windowSeconds Window duration in seconds
 */
export async function checkRateLimit(identifier, limit = 60, windowSeconds = 60) {
  const key = `rl:${identifier}`;
  const now = Date.now();

  if (redis) {
    try {
      if (redis.status === "wait") await redis.connect();
      const tx = redis.multi();
      tx.incr(key);
      tx.ttl(key);
      const results = await tx.exec();
      const count = results?.[0]?.[1] ?? 1;
      const ttl = results?.[1]?.[1] ?? -1;
      if (ttl === -1) {
        await redis.expire(key, windowSeconds);
      }
      const remaining = Math.max(0, limit - count);
      return {
        allowed: count <= limit,
        remaining,
        resetAt: now + (ttl > 0 ? ttl : windowSeconds) * 1000,
      };
    } catch {
      // Fall back to memory
    }
  }

  const existing = memoryStore.get(key);
  if (!existing || now > existing.resetAt) {
    const entry = { count: 1, resetAt: now + windowSeconds * 1000 };
    memoryStore.set(key, entry);
    return { allowed: true, remaining: limit - 1, resetAt: entry.resetAt };
  }

  existing.count += 1;
  return {
    allowed: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
  };
}

export function getClientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "127.0.0.1";
}
