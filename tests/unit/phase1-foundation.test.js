import { describe, it, expect, beforeEach } from "vitest";
import { z } from "zod";
import { getServerEnv, resetEnvCache } from "@/config/env";
import {
  ConflictError,
  RateLimitError,
  ValidationError,
} from "@/lib/errors";
import {
  apiV1Error,
  apiV1Success,
  handleV1ApiError,
  resolveRequestId,
} from "@/lib/response";
import { redactSensitiveData } from "@/server/monitoring/logger";

describe("Phase 1 Foundation", () => {
  beforeEach(() => {
    resetEnvCache();
  });

  it("validates environment variables and detects provider capabilities", () => {
    const env = getServerEnv({
      NODE_ENV: "development",
      GEMINI_API_KEY: "test-gemini-key",
      EMAIL_PROVIDER_API_KEY: "test-resend-key",
    });

    expect(env.NODE_ENV).toBe("development");
    expect(env.capabilities.gemini).toBe(true);
    expect(env.capabilities.openai).toBe(false);
    expect(env.capabilities.email).toBe(true);
    expect(env.effectiveEmailApiKey).toBe("test-resend-key");
  });

  it("throws actionable error in production if required secrets are missing", () => {
    expect(() =>
      getServerEnv({
        NODE_ENV: "production",
        DATABASE_URL: "",
        AUTH_SECRET: "",
      })
    ).toThrow(/Missing mandatory production environment variables/);
  });

  it("formats /api/v1 success and error envelopes with requestId", async () => {
    const req = new Request("http://localhost/api/v1/health", {
      headers: { "x-request-id": "req_1234567890" },
    });
    const reqId = resolveRequestId(req);
    expect(reqId).toBe("req_1234567890");

    const okRes = apiV1Success({ status: "healthy" }, { status: 201, requestId: reqId });
    expect(okRes.status).toBe(201);
    expect(okRes.headers.get("X-Request-Id")).toBe("req_1234567890");
    const okJson = await okRes.json();
    expect(okJson).toEqual({
      success: true,
      data: { status: "healthy" },
      meta: { requestId: "req_1234567890" },
    });

    const errRes = apiV1Error({
      code: "VALIDATION_ERROR",
      message: "Bad field",
      details: [{ field: "budget" }],
      status: 422,
      requestId: reqId,
    });
    expect(errRes.status).toBe(422);
    const errJson = await errRes.json();
    expect(errJson.success).toBe(false);
    expect(errJson.error.code).toBe("VALIDATION_ERROR");
    expect(errJson.meta.requestId).toBe("req_1234567890");
  });

  it("maps ZodError, ConflictError, RateLimitError, and Prisma codes safely", async () => {
    const schema = z.object({ title: z.string().min(3) });
    let zodErr;
    try {
      schema.parse({ title: "ab" });
    } catch (err) {
      zodErr = err;
    }

    const resZod = handleV1ApiError(zodErr, { requestId: "req-zod-1234" });
    expect(resZod.status).toBe(422);
    const bodyZod = await resZod.json();
    expect(bodyZod.error.code).toBe("VALIDATION_ERROR");
    expect(bodyZod.error.details[0].field).toBe("title");

    const resConflict = handleV1ApiError(new ConflictError("Version mismatch"));
    expect(resConflict.status).toBe(409);

    const resRate = handleV1ApiError(new RateLimitError("Slow down", 45));
    expect(resRate.status).toBe(429);
    expect(resRate.headers.get("Retry-After")).toBe("45");

    const resVal = handleV1ApiError(new ValidationError("Bad input"));
    expect(resVal.status).toBe(422);

    const resPrisma = handleV1ApiError({ code: "P2002" });
    expect(resPrisma.status).toBe(409);
  });

  it("redacts sensitive secrets recursively before logging", () => {
    const safe = redactSensitiveData({
      userId: "u1",
      passwordHash: "secret-hash",
      nested: {
        apiKey: "12345",
        authHeader: "Bearer abcdef",
      },
    });

    expect(safe.userId).toBe("u1");
    expect(safe.passwordHash).toBe("[REDACTED]");
    expect(safe.nested.apiKey).toBe("[REDACTED]");
    expect(safe.nested.authHeader).toBe("Bearer [REDACTED]");
  });
});
