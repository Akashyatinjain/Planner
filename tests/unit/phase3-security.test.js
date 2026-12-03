import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  generateSecureToken,
  hashToken,
  safeRedirectPath,
  timingSafeTokenEqual,
} from "@/server/security/tokens";
import { assertSafeExternalUrl } from "@/server/security/url-validator";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { enforceRateLimit } from "@/lib/rate-limit";
import { updateProfileSchema } from "@/schemas/user.schema";
import { authConfig } from "@/lib/auth.config";
import { calendarDateSchema } from "@/schemas/trip.schema";

describe("Phase 3 Security & Hardening", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("generates high-entropy hashed tokens and safely compares hashes", () => {
    const { rawToken, tokenHash, tokenPrefix } = generateSecureToken(32);
    expect(rawToken).toHaveLength(64);
    expect(tokenHash).toHaveLength(64);
    expect(tokenHash).not.toBe(rawToken);
    expect(tokenPrefix).toBe(rawToken.slice(0, 8));
    expect(timingSafeTokenEqual(hashToken(rawToken), tokenHash)).toBe(true);
    expect(timingSafeTokenEqual(hashToken("wrong"), tokenHash)).toBe(false);
  });

  it("blocks open redirect attempts via safeRedirectPath", () => {
    expect(safeRedirectPath("/trips/123")).toBe("/trips/123");
    expect(safeRedirectPath("https://evil.com")).toBe("/dashboard");
    expect(safeRedirectPath("//evil.com/phish")).toBe("/dashboard");
    expect(safeRedirectPath("/\\evil.com")).toBe("/dashboard");
    expect(safeRedirectPath(null, "/login")).toBe("/login");
  });

  it("blocks dangerous SSRF, local metadata, and non-HTTPS schemes", () => {
    expect(assertSafeExternalUrl("https://images.unsplash.com/photo-1")).toBe(
      "https://images.unsplash.com/photo-1"
    );
    expect(() => assertSafeExternalUrl("javascript:alert(1)")).toThrow();
    expect(() => assertSafeExternalUrl("file:///etc/passwd")).toThrow();
    expect(() => assertSafeExternalUrl("http://169.254.169.254/latest/meta-data")).toThrow();
    expect(() => assertSafeExternalUrl("https://10.0.0.5/internal")).toThrow();
    expect(() => assertSafeExternalUrl("https://192.168.1.1/admin")).toThrow();
    expect(() => assertSafeExternalUrl("https://user:pass@example.com")).toThrow();
  });

  it("rejects cross-site and cross-origin mutating requests via verifyOriginCsrf", () => {
    const sameOriginReq = new Request("http://localhost:3000/api/v1/trips", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
        "sec-fetch-site": "same-origin",
      },
    });
    expect(() => verifyOriginCsrf(sameOriginReq)).not.toThrow();

    const crossSiteReq = new Request("http://localhost:3000/api/v1/trips", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://attacker.example",
        "sec-fetch-site": "cross-site",
      },
    });
    expect(() => verifyOriginCsrf(crossSiteReq)).toThrow(/Cross-site/);
  });

  it("keeps auth claims bound to the original sign-in on a client session update", async () => {
    const claims = { id: "u1", sessionVersion: 1, role: "USER", name: "Traveller" };
    const result = await authConfig.callbacks.jwt({
      token: { ...claims },
      trigger: "update",
      session: { sessionVersion: 2, role: "ADMIN", name: "Other" },
    });
    expect(result).toEqual(claims);
  });

  it("rejects impossible calendar dates and leaves unrelated profile fields out of a patch", () => {
    expect(calendarDateSchema.safeParse("2026-02-30").success).toBe(false);
    expect(calendarDateSchema.parse("2026-12-01T00:00:00Z")).toBe("2026-12-01");
    expect(updateProfileSchema.parse({ name: "Traveller" })).toEqual({ name: "Traveller" });
  });

  it("enforces bounded rate limiting and rejects non-numeric defaultBudget safely", async () => {
    const key = `test-rl-${Date.now()}`;
    await enforceRateLimit(key, 2, 60);
    await enforceRateLimit(key, 2, 60);
    await expect(enforceRateLimit(key, 2, 60)).rejects.toThrow(/Too many requests/);

    const badProfile = updateProfileSchema.safeParse({ defaultBudget: "not-a-number" });
    expect(badProfile.success).toBe(false);
  });
});
