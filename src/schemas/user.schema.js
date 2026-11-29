import { z } from "zod";
import { optionalSafeExternalUrlSchema } from "@/server/security/url-validator";

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  bio: z.string().trim().max(500).nullable().optional(),
  image: optionalSafeExternalUrlSchema,
  homeCity: z.string().trim().max(120).nullable().optional(),
  preferredCurrency: z.string().trim().min(3).max(5).optional(),
  preferredLanguage: z.string().trim().min(2).max(10).optional(),
  defaultBudget: z.preprocess(
    (val) => {
      if (val === "" || val === undefined || val === null) return null;
      return typeof val === "string" ? Number(val) : val;
    },
    z.number().finite().nonnegative().max(100_000_000).nullable().optional()
  ),
  travelInterests: z.array(z.string().trim().max(60)).max(20).optional(),
  preferredTransport: z.array(z.string().trim().max(40)).max(15).optional(),
  dietaryPreferences: z.array(z.string().trim().max(40)).max(15).optional(),
  accommodationPrefs: z.array(z.string().trim().max(40)).max(15).optional(),
  notificationPrefs: z
    .object({
      emailInvitations: z.boolean().optional(),
      emailItineraryUpdates: z.boolean().optional(),
      emailBudgetWarnings: z.boolean().optional(),
      inAppAll: z.boolean().optional(),
    })
    .optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required").max(100),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(100),
});

export const deleteAccountSchema = z.object({
  confirmEmail: z.string().trim().email("Please confirm your account email").max(254),
  currentPassword: z.string().max(100).optional(),
});
