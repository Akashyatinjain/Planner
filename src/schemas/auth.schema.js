import { z } from "zod";

export const newPasswordSchema = z.string()
  .min(8, "Password must be at least 8 characters")
  .refine((password) => new TextEncoder().encode(password).length <= 72, "Password must fit within 72 UTF-8 bytes.");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Valid email address required").max(254),
  password: newPasswordSchema,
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
  password: newPasswordSchema,
});
