/**
 * Shared JSON client for versioned, legacy, and unwrapped API responses.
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

const statusMessages = {
  401: "Your session has expired. Sign in and try again.",
  403: "You don't have permission to perform this action.",
  404: "This item could not be found.",
  408: "The request timed out. Check your connection and try again.",
  409: "This item has changed. Refresh the page and try again.",
  422: "Check the information you entered and try again.",
  429: "Too many requests. Wait a moment and try again.",
  502: "The service is temporarily unavailable. Try again shortly.",
  503: "The service is temporarily unavailable. Try again shortly.",
  504: "The server took too long to respond. Try again shortly.",
};

function normalizeDetails(payload) {
  const details = payload?.error?.details ?? payload?.details;
  if (Array.isArray(details)) return details;
  if (!details || typeof details !== "object") return [];
  return Object.entries(details).flatMap(([field, messages]) =>
    Array.isArray(messages) ? messages.map((message) => ({ field, message })) : []
  );
}

function formatField(field) {
  const words = field.replaceAll(".", " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function getResponseErrorMessage(payload, details, response) {
  const { status } = response;
  const retryAfter = Number(response.headers.get("retry-after"));
  if (status === 429 && Number.isInteger(retryAfter) && retryAfter > 0) {
    return `Too many requests. Try again in ${retryAfter} seconds.`;
  }
  if (status === 422) {
    const issue = details.find((detail) => typeof detail?.message === "string" && detail.message);
    if (issue) {
      return typeof issue.field === "string" && issue.field
        ? `${formatField(issue.field)}. ${issue.message}`
        : issue.message;
    }
  }

  const message = typeof payload?.error === "string" ? payload.error : payload?.error?.message;
  if (status === 401 && message === "Authentication required.") return statusMessages[401];
  return (
    (typeof message === "string" && message) ||
    statusMessages[status] ||
    (status >= 500 ? "Something went wrong on the server. Try again shortly." : `Request failed (${status}).`)
  );
}

/**
 * Perform a JSON request and unwrap the response or throw an ApiClientError.
 * @template T
 * @param {string} url
 * @param {RequestInit & { idempotencyKey?: string }} [options]
 * @returns {Promise<{ data: T, meta: Record<string, unknown> }>}
 */
export async function apiRequest(url, options = {}) {
  const { idempotencyKey, headers, ...rest } = options;
  const requestHeaders = new Headers(headers);
  if (rest.body && !(rest.body instanceof FormData) && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }
  if (idempotencyKey && !requestHeaders.has("Idempotency-Key")) {
    requestHeaders.set("Idempotency-Key", idempotencyKey);
  }

  let response;
  try {
    response = await fetch(url, { ...rest, headers: requestHeaders });
  } catch (error) {
    if (rest.signal?.aborted || error?.name === "AbortError") throw error;
    throw new ApiClientError("Could not reach TripCraft. Check your connection and try again.", {
      code: "NETWORK_ERROR",
      status: 0,
    });
  }

  const payload = await response.json().catch(() => null);
  if (rest.signal?.aborted) throw rest.signal.reason;
  const requestId = response.headers.get("x-request-id") || payload?.meta?.requestId || null;

  if (!response.ok || payload?.success === false || payload?.ok === false) {
    const details = normalizeDetails(payload);
    throw new ApiClientError(getResponseErrorMessage(payload, details, response), {
      code: payload?.error?.code || "REQUEST_FAILED",
      status: response.status,
      details,
      requestId,
    });
  }

  if (payload == null && response.status !== 204 && response.status !== 205) {
    throw new ApiClientError("TripCraft returned an unreadable response. Try again shortly.", {
      code: "INVALID_RESPONSE",
      status: response.status,
      requestId,
    });
  }

  return {
    data: payload && typeof payload === "object" && "data" in payload ? payload.data : payload,
    meta: payload?.meta ?? { requestId },
  };
}
