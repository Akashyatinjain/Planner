import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const resetSchema = z.object({
  token: z.string().min(10, "Invalid reset token"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100)
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
});

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit(`reset-pwd:${ip}`, 10, 300);
    if (!rl.allowed) {
      return apiError("Too many attempts. Please wait before trying again.", 429);
    }

    const body = await readJson(request);
    const { token, password } = resetSchema.parse(body);

    const record = await prisma.passwordResetToken.findUnique({
      where: { token },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      return apiError("This password reset link is invalid or has expired.", 400);
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const reset = await prisma.$transaction(async (tx) => {
      // Update the account first to serialize resets for the same email.
      const account = await tx.user.updateMany({
        where: { email: record.email, isDisabled: false },
        data: { passwordHash },
      });
      if (!account.count) return false;

      const now = new Date();
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (!claimed.count) {
        const error = new Error("This password reset link is invalid or has expired.");
        error.statusCode = 400;
        throw error;
      }
      await tx.passwordResetToken.updateMany({
        where: { email: record.email, usedAt: null },
        data: { usedAt: now },
      });
      return true;
    });
    if (!reset) return apiError("This password reset link is invalid or has expired.", 400);

    return apiSuccess({ message: "Password updated successfully. You can now sign in." });
  } catch (error) {
    return handleApiError(error);
  }
}
