import { beforeEach, expect, it, vi } from "vitest";
import { authService } from "@/server/services/auth.service";
import { prisma } from "@/lib/db";
import { sendVerificationEmail } from "@/lib/email";
import { enforceRateLimit } from "@/lib/rate-limit";
import { hashToken } from "@/server/security/tokens";

vi.mock("@/lib/db", () => ({
  prisma: { user: { findUnique: vi.fn() }, verificationToken: { create: vi.fn() } },
}));
vi.mock("@/lib/audit", () => ({ recordAuditLog: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: vi.fn() }));
vi.mock("@/lib/email", () => ({
  sendPasswordResetEmail: vi.fn(),
  sendVerificationEmail: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

it("resends a fresh verification link with the invite callback and keeps the account response generic", async () => {
  const email = "guest@example.com";
  const callbackUrl = "/trips/invite/share-token";
  prisma.user.findUnique.mockResolvedValueOnce({ name: "Guest", emailVerified: null });
  const result = await authService.resendVerification({ email, callbackUrl });

  const [, , token, returnPath] = sendVerificationEmail.mock.calls[0];
  expect(returnPath).toBe(callbackUrl);
  expect(prisma.verificationToken.create).toHaveBeenCalledWith({
    data: { identifier: email, token: hashToken(token), expires: expect.any(Date) },
  });
  expect(enforceRateLimit).toHaveBeenCalledWith(`verify-email:resend:${hashToken(email)}`, 3, 900);

  prisma.user.findUnique.mockResolvedValueOnce(null);
  await expect(authService.resendVerification({ email: "unknown@example.com" })).resolves.toEqual(result);
  expect(sendVerificationEmail).toHaveBeenCalledTimes(1);
});
