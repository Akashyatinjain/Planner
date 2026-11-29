/**
 * Centralized browser/client API helper supporting both `/api/v1` canonical envelopes
 * (`{ success, data, error, meta }`) and legacy `/api` envelopes (`{ ok, data, error }`).
 */
export class ApiClientError extends Error {
  constructor(message, { code = "REQUEST_FAILED", status = 500, details = [], requestId } = {}) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
    this.details = details;
    this.requestId = requestId;
  }
}

/**
 * Perform a JSON request and unwrap `{ success, data }` or throw `ApiClientError`.
 * @template T
 * @param {string} url
 * @param {RequestInit & { idempotencyKey?: string }} [options]
 * @returns {Promise<{ data: T, meta: Record<string, unknown> }>}
 */
export async function apiRequest(url, options = {}) {
  const { idempotencyKey, headers = {}, ...rest } = options;
  const mergedHeaders = {
    ...(rest.body && !(rest.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
    ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    ...headers,
  };

  const response = await fetch(url, {
    ...rest,
    headers: mergedHeaders,
  });

  const payload = await response.json().catch(() => null);
  const requestId = response.headers.get("x-request-id") || payload?.meta?.requestId || null;

  if (!response.ok || payload?.success === false || payload?.ok === false) {
    const message =
      payload?.error?.message ||
      (typeof payload?.error === "string" ? payload.error : null) ||
      `Request failed (${response.status})`;
    const code = payload?.error?.code || "REQUEST_FAILED";
    const details = Array.isArray(payload?.error?.details) ? payload.error.details : [];
    throw new ApiClientError(message, {
      code,
      status: response.status,
      details,
      requestId,
    });
  }

  return {
    data: payload?.data ?? payload,
    meta: payload?.meta ?? { requestId },
  };
}
