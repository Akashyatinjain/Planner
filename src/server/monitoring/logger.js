import * as Sentry from "@sentry/nextjs";

const LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|apikey|api_key|authorization|cookie|credential|dsn|privatekey|refresh_token|access_token/i;

/**
 * Recursively redact sensitive properties from objects before logging or telemetry export.
 * @param {unknown} value
 * @param {number} [depth]
 * @returns {unknown}
 */
export function redactSensitiveData(value, depth = 0) {
  if (depth > 6 || value === null || value === undefined) return value;
  if (typeof value === "string") {
    if (value.startsWith("Bearer ")) return "Bearer [REDACTED]";
    return value;
  }
  if (typeof value !== "object") return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      code: value.code,
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, depth + 1));
  }

  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = "[REDACTED]";
    } else {
      out[key] = redactSensitiveData(val, depth + 1);
    }
  }
  return out;
}

function getMinLevel() {
  const configured = process.env.LOG_LEVEL || "info";
  return LEVELS[configured] ?? LEVELS.info;
}

function emit(level, message, context = {}) {
  if ((LEVELS[level] ?? LEVELS.info) < getMinLevel()) return;

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: "tripcraft-ai",
    message,
    ...redactSensitiveData(context),
  };

  if (process.env.NODE_ENV === "test") return;

  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug(message, context) {
    emit("debug", message, context);
  },
  info(message, context) {
    emit("info", message, context);
  },
  warn(message, context) {
    emit("warn", message, context);
  },
  error(message, context = {}) {
    emit("error", message, context);
    if (process.env.SENTRY_DSN && context?.error instanceof Error) {
      try {
        Sentry.captureException(context.error, {
          extra: redactSensitiveData({ ...context, error: undefined }),
        });
      } catch {
        // Ignore telemetry transport errors
      }
    }
  },
};
