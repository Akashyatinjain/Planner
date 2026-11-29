/**
 * Typed domain and HTTP application error hierarchy for TripCraft AI.
 */
export class AppError extends Error {
  /**
   * @param {string} message
   * @param {{ code?: string, statusCode?: number, details?: unknown[], isOperational?: boolean }} [options]
   */
  constructor(
    message,
    { code = "INTERNAL_ERROR", statusCode = 500, details = [], isOperational = true } = {}
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = Array.isArray(details) ? details : [details];
    this.isOperational = isOperational;
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Invalid request.", details = []) {
    super(message, { code: "BAD_REQUEST", statusCode: 400, details });
  }
}

export class ValidationError extends AppError {
  constructor(message = "Validation failed.", details = []) {
    super(message, { code: "VALIDATION_ERROR", statusCode: 422, details });
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "Authentication required.") {
    super(message, { code: "UNAUTHORIZED", statusCode: 401 });
  }
}

export class AuthorizationError extends AppError {
  constructor(message = "You do not have permission to perform this action.") {
    super(message, { code: "FORBIDDEN", statusCode: 403 });
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Requested resource was not found.") {
    super(message, { code: "NOT_FOUND", statusCode: 404 });
  }
}

export class ConflictError extends AppError {
  constructor(message = "The resource changed concurrently. Refresh and try again.", details = []) {
    super(message, { code: "CONFLICT", statusCode: 409, details });
  }
}

export class RateLimitError extends AppError {
  constructor(message = "Too many requests. Please slow down.", retryAfterSeconds = 60) {
    super(message, {
      code: "RATE_LIMITED",
      statusCode: 429,
      details: [{ retryAfterSeconds }],
    });
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class ExternalProviderError extends AppError {
  constructor(provider, message = "External travel service is temporarily unavailable.") {
    super(message, {
      code: "EXTERNAL_PROVIDER_ERROR",
      statusCode: 503,
      details: provider ? [{ provider }] : [],
    });
    this.provider = provider;
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = "Service is temporarily unavailable.") {
    super(message, { code: "SERVICE_UNAVAILABLE", statusCode: 503 });
  }
}
