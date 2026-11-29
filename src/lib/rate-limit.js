import { redis } from "./redis";
import { RateLimitError } from "./errors";

const MAX_MEMORY_KEYS = 5000;
const globalForRateLimit = globalThis;
if (!globalForRateLimit.__rateLimitMemory) {
  globalForRateLimit.__rateLimitMemory = new Map();
}
const memoryStore = globalForRateLimit.__rateLimitMemory;

const LUA_FIXED_WINDOW = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local pttl = redis.call("PTTL", KEYS[1])
if pttl < 0 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
  pttl = tonumber(ARGV[1])
end
return { current, pttl }
`;

function pruneMemoryStore(now) {
  if (memoryStore.size <= MAX_MEMORY_KEYS) return;
  for (const [k, v] of memoryStore.entries()) {
    if (now > v.resetAt) {
      memoryStore.delete(k);
    }
    if (memoryStore.size <= MAX_MEMORY_KEYS * 0.8) break;
  }
  while (memoryStore.size > MAX_MEMORY_KEYS) {
    const oldestKey = memoryStore.keys().next().value;
    if (!oldestKey) break;
    memoryStore.delete(oldestKey);
  }
}

/**
 * Atomic fixed-window rate limiter backed by Redis Lua script with a bounded LRU-like memory fallback.
 * @param {string} identifier Unique key (e.g., IP or userId + route)
 * @param {number} [limit=60] Max requests allowed in window
 * @param {number} [windowSeconds=60] Window duration in seconds
 */
export async function checkRateLimit(identifier, limit = 60, windowSeconds = 60) {
  const key = `rl:${identifier}`;
  const now = Date.now();
  const windowMs = windowSeconds * 1000;

  if (redis) {
    try {
      if (redis.status === "wait") await redis.connect();
      const result = await redis.eval(LUA_FIXED_WINDOW, 1, key, String(windowMs));
      const count = Number(result?.[0] ?? 1);
      const pttl = Number(result?.[1] ?? windowMs);
      return {
        allowed: count <= limit,
        remaining: Math.max(0, limit - count),
        resetAt: now + Math.max(0, pttl),
        retryAfterSeconds: Math.max(1, Math.ceil(pttl / 1000)),
      };
    } catch {
      // Graceful fallback below when Redis is unavailable
    }
  }

  pruneMemoryStore(now);
  const existing = memoryStore.get(key);
  if (!existing || now > existing.resetAt) {
    const entry = { count: 1, resetAt: now + windowMs };
    memoryStore.set(key, entry);
    return {
      allowed: true,
      remaining: limit - 1,
      resetAt: entry.resetAt,
      retryAfterSeconds: windowSeconds,
    };
  }

  existing.count += 1;
  memoryStore.delete(key);
  memoryStore.set(key, existing);

  return {
    allowed: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

/**
 * Enforce rate limit and throw typed `RateLimitError` (429) when exhausted.
 */
export async function enforceRateLimit(identifier, limit = 60, windowSeconds = 60) {
  const res = await checkRateLimit(identifier, limit, windowSeconds);
  if (!res.allowed) {
    throw new RateLimitError("Too many requests. Please try again shortly.", res.retryAfterSeconds);
  }
  return res;
}

/**
 * Extract client IP safely. Only trusts proxy forwarding headers when `TRUST_PROXY=true`.
 */
export function getClientIp(request) {
  const trustProxy = process.env.TRUST_PROXY === "true" || Boolean(process.env.VERCEL);
  if (trustProxy) {
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0].trim();
  }
  return request.headers.get("x-real-ip") || "127.0.0.1";
}
