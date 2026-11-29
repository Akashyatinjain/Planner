import Redis from "ioredis";

const globalForRedis = globalThis;

if (!globalForRedis.__memoryCache) {
  globalForRedis.__memoryCache = new Map();
}

const memoryCache = globalForRedis.__memoryCache;

function createRedisClient() {
  if (!process.env.REDIS_URL) return null;
  try {
    const client = new Redis(process.env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy(times) {
        if (times > 2) return null;
        return Math.min(times * 200, 1000);
      },
    });
    client.on("error", () => {
      // Gracefully fall back to in-memory store when Redis is unavailable
    });
    return client;
  } catch {
    return null;
  }
}

export const redis = globalForRedis.redisClient ?? createRedisClient();
if (process.env.NODE_ENV !== "production") {
  globalForRedis.redisClient = redis;
}

function getMemoryValue(key) {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value;
}

function setMemoryValue(key, value, ttlSeconds) {
  memoryCache.set(key, {
    value,
    expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
  });
}

/**
 * Retrieve a JSON-parsed value from Redis (or in-memory fallback).
 */
export async function cacheGet(key) {
  if (redis) {
    try {
      if (redis.status === "wait") await redis.connect();
      const raw = await redis.get(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      // Fallback below
    }
  }
  return getMemoryValue(key);
}

/**
 * Store a JSON value in Redis (or in-memory fallback) with optional TTL in seconds.
 */
export async function cacheSet(key, value, ttlSeconds = 300) {
  if (redis) {
    try {
      if (redis.status === "wait") await redis.connect();
      const serialized = JSON.stringify(value);
      if (ttlSeconds) {
        await redis.set(key, serialized, "EX", ttlSeconds);
      } else {
        await redis.set(key, serialized);
      }
      return true;
    } catch {
      // Fallback below
    }
  }
  setMemoryValue(key, value, ttlSeconds);
  return true;
}

export async function cacheDel(key) {
  memoryCache.delete(key);
  if (redis) {
    try {
      if (redis.status === "wait") await redis.connect();
      await redis.del(key);
    } catch {
      // Ignore
    }
  }
}
