import crypto from "crypto";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "@/lib/errors";
import { logger } from "@/server/monitoring/logger";

const SAFE_REQUEST_ID_RE = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * Resolve or generate a correlation request ID for API responses and logs.
 * @param {Request} [request]
 * @returns {string}
 */
export function resolveRequestId(request) {
  const incoming = request?.headers?.get?.("x-request-id")?.trim();
  if (incoming && SAFE_REQUEST_ID_RE.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
}

/**
 * Build standard `/api/v1` success JSON response.
 * @template T
 * @param {T} data
 * @param {{ status?: number, requestId?: string, meta?: Record<string, unknown>, headers?: Record<string, string> }} [options]
 */
export function apiV1Success(data, { status = 200, requestId, meta = {}, headers = {} } = {}) {
  const reqId = requestId || resolveRequestId();
  return NextResponse.json(
    {
      success: true,
      data,
      meta: {
        requestId: reqId,
        ...meta,
      },
    },
    {
      status,
      headers: {
        "X-Request-Id": reqId,
        ...headers,
      },
    }
  );
}

/**
 * Build paginated `/api/v1` success response.
 */
export function apiV1Paginated(
  items,
  { page = 1, limit = 20, total = 0, nextCursor = null, requestId, meta = {}, headers = {} } = {}
) {
  return apiV1Success(
    { items },
    {
      status: 200,
      requestId,
      headers,
      meta: {
        pagination: {
          page,
          limit,
          total,
          totalPages: limit > 0 ? Math.ceil(total / limit) : 0,
          nextCursor,
        },
        ...meta,
      },
    }
  );
}

/**
 * Build standard `/api/v1` error JSON response.
 */
export function apiV1Error({
  code = "INTERNAL_ERROR",
  message = "An unexpected server error occurred.",
  details = [],
  status = 500,
  requestId,
  headers = {},
}) {
  const reqId = requestId || resolveRequestId();
  return NextResponse.json(
    {
      success: false,
      error: {
        code,
        message,
        details: Array.isArray(details) ? details : [details],
      },
      meta: {
        requestId: reqId,
      },
    },
    {
      status,
      headers: {
        "X-Request-Id": reqId,
        ...headers,
      },
    }
  );
}

/**
 * Parse JSON request body safely with optional body and byte size guard.
 */
export async function readV1Json(request, { optional = false, maxBytes = 1_048_576 } = {}) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > maxBytes) {
    throw new AppError("Request payload exceeds maximum allowed size.", {
      code: "PAYLOAD_TOO_LARGE",
      statusCode: 413,
    });
  }

  const raw = await request.text();
  if (Buffer.byteLength(raw, "utf8") > maxBytes) {
    throw new AppError("Request payload exceeds maximum allowed size.", {
      code: "PAYLOAD_TOO_LARGE",
      statusCode: 413,
    });
  }

  if (optional && !raw.trim()) return {};

  try {
    return JSON.parse(raw);
  } catch {
    throw new AppError("Request body must contain valid JSON.", {
      code: "INVALID_JSON",
      statusCode: 400,
    });
  }
}

/**
 * Convert domain, validation, auth, and database exceptions into standard `/api/v1` errors.
 */
export function handleV1ApiError(error, { requestId, route, userId } = {}) {
  const reqId = requestId || resolveRequestId();

  if (error instanceof ZodError) {
    const details = error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
    return apiV1Error({
      code: "VALIDATION_ERROR",
      message: "Invalid request data.",
      details,
      status: 422,
      requestId: reqId,
    });
  }

  if (error instanceof AppError) {
    const headers = error.retryAfterSeconds
      ? { "Retry-After": String(error.retryAfterSeconds) }
      : {};
    if (error.statusCode >= 500) {
      logger.error("Operational 5xx error", { requestId: reqId, route, userId, error });
    }
    return apiV1Error({
      code: error.code,
      message: error.message,
      details: error.details,
      status: error.statusCode,
      requestId: reqId,
      headers,
    });
  }

  if (error?.name === "AuthzError" && error?.statusCode) {
    const codeMap = {
      401: "UNAUTHORIZED",
      403: "FORBIDDEN",
      404: "NOT_FOUND",
      422: "VALIDATION_ERROR",
    };
    return apiV1Error({
      code: codeMap[error.statusCode] || "FORBIDDEN",
      message: error.message,
      status: error.statusCode,
      requestId: reqId,
    });
  }

  const dbCode = error?.errorCode || error?.code;
  if (dbCode === "P2002") {
    return apiV1Error({
      code: "DUPLICATE_RESOURCE",
      message: "A record with this unique value already exists.",
      status: 409,
      requestId: reqId,
    });
  }
  if (dbCode === "P2025") {
    return apiV1Error({
      code: "NOT_FOUND",
      message: "Requested record was not found.",
      status: 404,
      requestId: reqId,
    });
  }
  if (dbCode === "P2003" || dbCode === "P2034") {
    return apiV1Error({
      code: "CONFLICT",
      message: "This change conflicts with current data. Refresh and try again.",
      status: 409,
      requestId: reqId,
    });
  }
  if (
    ["P1000", "P1001", "P1002", "P1003", "P1010", "P1011", "P1017", "P2021", "P2022", "P2024", "P2028"].includes(
      dbCode
    )
  ) {
    logger.error("Database infrastructure/schema error", {
      requestId: reqId,
      route,
      dbCode,
      error,
    });
    return apiV1Error({
      code: "DATABASE_UNAVAILABLE",
      message: "Database service is temporarily unavailable.",
      status: 503,
      requestId: reqId,
    });
  }

  logger.error("Unhandled API exception", { requestId: reqId, route, userId, error });
  return apiV1Error({
    code: "INTERNAL_ERROR",
    message: "An unexpected server error occurred. Try again shortly.",
    status: 500,
    requestId: reqId,
  });
}
