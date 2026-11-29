import { z } from "zod";

export const verificationStatusEnum = z.enum([
  "VERIFIED",
  "ESTIMATED",
  "UNVERIFIED",
  "STALE",
  "UNAVAILABLE",
]);

export const canonicalPlaceSchema = z.object({
  provider: z.string().min(1),
  externalId: z.string().min(1),
  canonicalName: z.string().min(1),
  formattedAddress: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  state: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  categories: z.array(z.string()).default([]),
  openingHoursText: z.string().nullable().optional(),
  openingHoursJson: z.any().nullable().optional(),
  weeklyClosedDays: z.array(z.string()).default([]),
  rating: z.number().nullable().optional(),
  reviewCount: z.number().int().nullable().optional(),
  estimatedDurationMin: z.number().int().positive().nullable().optional(),
  accessibilitySummary: z.string().nullable().optional(),
  sourceUrl: z.string().nullable().optional(),
  verificationStatus: verificationStatusEnum,
  retrievedAt: z.string(),
  expiresAt: z.string().nullable().optional(),
  attribution: z.string().nullable().optional(),
});

export const destinationCandidateSchema = z.object({
  provider: z.string(),
  externalId: z.string().nullable(),
  name: z.string(),
  formatted: z.string(),
  city: z.string().nullable().optional(),
  state: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string().nullable().optional(),
  verificationStatus: verificationStatusEnum,
});
