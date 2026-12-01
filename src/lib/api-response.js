import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { resolveRequestId } from "@/lib/response";
import { logger } from "@/server/monitoring/logger";

export function apiSuccess(data, status = 200, headers = {}) {
  return NextResponse.json({ ok: true, data }, { status, headers });
}

export function apiError(message, status = 400, details = null, headers = {}) {
  return NextResponse.json(
    {
      ok: false,
      error: message,
      ...(details ? { details } : {}),
    },
    { status, headers }
  );
}

export async function readJson(request, { optional = false } = {}) {
  const body = await request.text();
  if (optional && !body.trim()) return {};
  try {
    return JSON.parse(body);
  } catch {
    const error = new Error("Request body must contain valid JSON.");
    error.statusCode = 400;
    throw error;
  }
}

function databaseFailure(error, dbCode, message) {
  const requestId = resolveRequestId();
  logger.error("Database request failed", { requestId, dbCode, error });
  return apiError(message, 503, null, { "X-Request-Id": requestId });
}

export function handleApiError(error) {
  if (error instanceof ZodError) {
    return apiError("Validation failed", 422, error.flatten().fieldErrors);
  }
  if (error?.code === "P2002") {
    return apiError("A record with this unique value already exists.", 409);
  }
  if (error?.code === "P2025") {
    return apiError("Requested record was not found.", 404);
  }
  if (error?.code === "P2003" || error?.code === "P2034") {
    return apiError("This change conflicts with the current data. Refresh and try again.", 409);
  }
  const dbCode = error?.errorCode || error?.code;
  if (dbCode === "P2021" || dbCode === "P2022") {
    return databaseFailure(error, dbCode, "The database schema needs to be initialized or updated.");
  }
  if (["P1000", "P1001", "P1002", "P1003", "P1010", "P1011", "P1012", "P1013", "P1017", "P2024", "P2028"].includes(dbCode)) {
    return databaseFailure(error, dbCode, "The database is temporarily unavailable. Try again shortly.");
  }
  if (error?.statusCode && error?.message) {
    const headers = error.retryAfterSeconds
      ? { "Retry-After": String(error.retryAfterSeconds) }
      : {};
    return apiError(
      error.message,
      error.statusCode,
      Array.isArray(error.details) && error.details.length ? error.details : null,
      headers
    );
  }
  const requestId = resolveRequestId();
  logger.error("Unhandled legacy API exception", { requestId, error });
  return apiError("An unexpected server error occurred. Try again shortly.", 500, null, {
    "X-Request-Id": requestId,
  });
}
