import { cacheGet, cacheSet, redis } from "@/lib/redis";
import { prisma } from "@/lib/db";
import { logger } from "@/server/monitoring/logger";

const inFlightRequests = new Map();

/**
 * Fetch external HTTP JSON with hard timeout and safe status checking.
 * @param {string} url
 * @param {RequestInit} [options]
 * @param {number} [timeoutMs=8000]
 */
export async function fetchExternalJson(url, options = {}, timeoutMs = 8000) {
  const signal = options.signal || AbortSignal.timeout(timeoutMs);
  const res = await fetch(url, {
    ...options,
    signal,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { ok: res.ok, status: res.status, json, rawText: text };
}

/**
 * Deduplicate concurrent identical upstream requests (singleflight) and cache via Redis.
 * Never use this for private user/trip data.
 * @template T
 * @param {string} cacheKey
 * @param {number} ttlSeconds
 * @param {() => Promise<T>} fetcher
 * @returns {Promise<T>}
 */
export async function withSingleflightCache(cacheKey, ttlSeconds, fetcher) {
  const cached = await cacheGet(cacheKey);
  if (cached !== null) return cached;

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey);
  }

  const promise = (async () => {
    try {
      const value = await fetcher();
      if (value !== null && value !== undefined) {
        await cacheSet(cacheKey, value, ttlSeconds);
      }
      return value;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, promise);
  return promise;
}

const localCircuits = new Map();

/**
 * Execute provider request behind a failure-counting circuit breaker.
 * Opens circuit for `cooldownSeconds` after `failureThreshold` consecutive failures.
 */
export async function withCircuitBreaker(
  provider,
  fn,
  { failureThreshold = 5, cooldownSeconds = 60 } = {}
) {
  const openKey = `cb:open:${provider}`;
  const failKey = `cb:fail:${provider}`;

  if (redis) {
    try {
      if (redis.status === "wait") await redis.connect();
      const isOpen = await redis.get(openKey);
      if (isOpen) {
        throw new Error(`Circuit breaker open for ${provider}`);
      }
    } catch (err) {
      if (err.message.includes("Circuit breaker open")) throw err;
    }
  } else {
    const local = localCircuits.get(provider);
    if (local?.openUntil && Date.now() < local.openUntil) {
      throw new Error(`Circuit breaker open for ${provider}`);
    }
  }

  try {
    const result = await fn();
    if (redis) {
      await redis.del(failKey).catch(() => {});
    } else {
      localCircuits.delete(provider);
    }
    return result;
  } catch (err) {
    if (redis) {
      try {
        const count = await redis.incr(failKey);
        if (count === 1) await redis.expire(failKey, cooldownSeconds);
        if (count >= failureThreshold) {
          await redis.set(openKey, "1", "EX", cooldownSeconds);
        }
      } catch {
        // Ignore Redis metric error
      }
    } else {
      const prev = localCircuits.get(provider) || { fails: 0, openUntil: 0 };
      const fails = prev.fails + 1;
      localCircuits.set(provider, {
        fails,
        openUntil: fails >= failureThreshold ? Date.now() + cooldownSeconds * 1000 : 0,
      });
    }
    throw err;
  }
}

/**
 * Log provider latency, outcome, and estimated cost cleanly to `ApiUsageLog`.
 */
export async function logProviderCall({
  userId = null,
  tripId = null,
  provider,
  model = "api",
  operation,
  promptTokens = 0,
  completionTokens = 0,
  estimatedCostUsd = 0,
  latencyMs = 0,
  success = true,
  errorMessage = null,
}) {
  try {
    await prisma.apiUsageLog.create({
      data: {
        userId,
        tripId,
        provider,
        model,
        operation,
        promptTokens,
        completionTokens,
        estimatedCostUsd,
        latencyMs,
        success,
        errorMessage: errorMessage ? String(errorMessage).slice(0, 400) : null,
      },
    });
  } catch (err) {
    logger.warn("Failed to record ApiUsageLog", { provider, operation, error: err.message });
  }
}
