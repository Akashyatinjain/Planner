import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { BadRequestError, ConflictError, NotFoundError, ServiceUnavailableError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { recordAuditLog } from "@/lib/audit";
import { getAuthCallbackPath } from "@/lib/auth-callback";
import { isEmailConfigured, sendPasswordResetEmail, sendVerificationEmail } from "@/lib/email";
import { generateSecureToken, hashToken } from "@/server/security/tokens";
import {
  forgotPasswordSchema,
  registerSchema,
  resetPasswordSchema,
  resendVerificationSchema,
  verifyEmailSchema,
} from "@/schemas/auth.schema";

export const authService = {
  async registerUser(rawInput) {
    const input = registerSchema.parse(rawInput);
    const email = input.email.toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictError("An account with this email already exists.");
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const { rawToken, tokenHash } = generateSecureToken(32);
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: input.name,
          email,
          passwordHash,
          homeCity: input.homeCity || null,
          preferredCurrency: input.preferredCurrency || "INR",
        },
        select: {
          id: true,
          name: true,
          email: true,
          preferredCurrency: true,
          createdAt: true,
        },
      });

      await tx.userPreference.create({
        data: {
          userId: created.id,
          homeCity: input.homeCity || null,
          preferredCurrency: input.preferredCurrency || "INR",
        },
      });

      await tx.verificationToken.create({
        data: {
          identifier: email,
          token: tokenHash,
          expires,
        },
      });

      return created;
    });

    await recordAuditLog({
      userId: user.id,
      action: "USER_REGISTERED",
      entityType: "USER",
      entityId: user.id,
      details: { email },
    });

    const emailRes = await sendVerificationEmail(
      email,
      user.name,
      rawToken,
      getAuthCallbackPath(input.callbackUrl)
    );
    const isDevPreview = process.env.NODE_ENV !== "production" && emailRes?.devFallback;

    return {
      user,
      message: isDevPreview
        ? "Account created cleanly. Use the development verification link to verify your email."
        : "Account created cleanly. Check your email inbox to verify your address.",
      verificationEmailSent: Boolean(emailRes?.ok && !isDevPreview),
      ...(isDevPreview ? { devVerificationToken: rawToken } : {}),
    };
  },

  async verifyEmail(rawInput) {
    const input = verifyEmailSchema.parse(rawInput);
    const tokenHash = hashToken(input.token);

    const record = await prisma.verificationToken.findFirst({
      where: {
        OR: [{ token: tokenHash }, { token: input.token }],
      },
    });

    if (!record) {
      throw new BadRequestError("Verification token is invalid or has already been used.");
    }

    if (record.expires < new Date()) {
      await prisma.verificationToken.delete({ where: { token: record.token } }).catch(() => {});
      throw new BadRequestError("Verification link has expired. Request a new verification email.");
    }

    const user = await prisma.$transaction(async (tx) => {
      const claim = await tx.verificationToken.deleteMany({
        where: { identifier: record.identifier, token: record.token, expires: { gt: new Date() } },
      });
      if (!claim.count) throw new BadRequestError("Verification token is invalid or has already been used.");
      const account = await tx.user.findUnique({
        where: { email: record.identifier },
        select: { id: true, email: true, deletedAt: true, isDisabled: true },
      });
      if (!account || account.deletedAt || account.isDisabled) {
        throw new NotFoundError("Account associated with this verification link was not found.");
      }
      await tx.user.update({ where: { id: account.id }, data: { emailVerified: new Date() } });
      return account;
    });

    await recordAuditLog({
      userId: user.id,
      action: "USER_EMAIL_VERIFIED",
      entityType: "USER",
      entityId: user.id,
    });

    return { verified: true, email: user.email };
  },

  async resendVerification(rawInput) {
    const input = resendVerificationSchema.parse(rawInput);
    if (process.env.NODE_ENV === "production" && !isEmailConfigured()) {
      throw new ServiceUnavailableError("Verification email is temporarily unavailable.");
    }

    const email = input.email.toLowerCase();
    await enforceRateLimit(`verify-email:resend:${hashToken(email)}`, 3, 900);
    const user = await prisma.user.findUnique({
      where: { email },
      select: { name: true, emailVerified: true, isDisabled: true, deletedAt: true },
    });

    if (user && !user.emailVerified && !user.isDisabled && !user.deletedAt) {
      const { rawToken, tokenHash } = generateSecureToken(32);
      await prisma.verificationToken.create({
        data: {
          identifier: email,
          token: tokenHash,
          expires: new Date(Date.now() + 86_400_000),
        },
      });
      await sendVerificationEmail(email, user.name, rawToken, getAuthCallbackPath(input.callbackUrl));
    }

    return { message: "If this account needs verification, a new link will be sent." };
  },

  async requestPasswordReset(rawInput) {
    const input = forgotPasswordSchema.parse(rawInput);
    if (process.env.NODE_ENV === "production" && !isEmailConfigured()) {
      throw new ServiceUnavailableError("Password reset email is temporarily unavailable.");
    }
    const email = input.email.toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, passwordHash: true, isDisabled: true, deletedAt: true },
    });

    if (!user || user.isDisabled || user.deletedAt) {
      return {
        sent: true,
        message: "If an account exists for that email, reset instructions have been sent.",
      };
    }

    const { rawToken, tokenHash } = generateSecureToken(32);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await prisma.passwordResetToken.create({
      data: {
        email,
        token: tokenHash,
        expiresAt,
      },
    });

    await recordAuditLog({
      userId: user.id,
      action: "PASSWORD_RESET_REQUESTED",
      entityType: "USER",
      entityId: user.id,
    });

    const emailRes = await sendPasswordResetEmail(email, user.name, rawToken);
    const isDevPreview = process.env.NODE_ENV !== "production" && emailRes?.devFallback;

    return {
      sent: true,
      message: "If an account exists for that email, reset instructions have been sent.",
      ...(isDevPreview ? { devResetToken: rawToken } : {}),
    };
  },

  async resetPassword(rawInput) {
    const input = resetPasswordSchema.parse(rawInput);
    const tokenHash = hashToken(input.token);

    const record = await prisma.passwordResetToken.findFirst({
      where: {
        OR: [{ token: tokenHash }, { token: input.token }],
      },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestError("Password reset link is invalid, used, or expired.");
    }

    const user = await prisma.user.findUnique({ where: { email: record.email } });
    if (!user || user.isDisabled || user.deletedAt) {
      throw new NotFoundError("Account is not eligible for password reset.");
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    await prisma.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: { id: user.id, sessionVersion: user.sessionVersion, isDisabled: false, deletedAt: null },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      });
      if (!updated.count) throw new BadRequestError("Request a fresh password reset link.");

      const usedAt = new Date();
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: usedAt } },
        data: { usedAt },
      });
      if (!claimed.count) throw new BadRequestError("Password reset link is invalid, used, or expired.");
      await tx.passwordResetToken.updateMany({
        where: { email: record.email, usedAt: null },
        data: { usedAt },
      });
    });

    await recordAuditLog({
      userId: user.id,
      action: "USER_PASSWORD_RESET",
      entityType: "USER",
      entityId: user.id,
    });

    return { reset: true };
  },
};
