import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Valid email address required").max(254),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
  homeCity: z.string().trim().max(100).optional(),
  preferredCurrency: z.string().trim().min(3).max(5).optional(),
  callbackUrl: z.string().max(2048).optional(),
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(16, "Invalid verification token").max(256),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Valid email address required").max(254),
});

export const resendVerificationSchema = forgotPasswordSchema.extend({
  callbackUrl: z.string().max(2048).nullish(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, "Invalid reset token").max(256),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
});
