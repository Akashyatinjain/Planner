import { z } from "zod";
import { optionalSafeExternalUrlSchema } from "@/server/security/url-validator";

const tripDate = z
  .string()
  .refine((value) => Number.isFinite(Date.parse(value)), "Enter a valid date.");

export const tripStatusSchema = z.enum([
  "DRAFT",
  "PLANNING",
  "UPCOMING",
  "ACTIVE",
  "COMPLETED",
  "CANCELLED",
  "ARCHIVED",
]);

export const existingReservationSchema = z.object({
  entityType: z.enum(["ACCOMMODATION", "TRANSPORT", "ACTIVITY"]).default("ACCOMMODATION"),
  title: z.string().trim().min(1).max(120),
  provider: z.string().trim().max(80).optional(),
  confirmationCode: z.string().trim().max(80).optional(),
  referenceUrl: optionalSafeExternalUrlSchema,
  notes: z.string().trim().max(400).optional(),
});

export const budgetAllocationSchema = z
  .object({
    accommodationPct: z.coerce.number().min(0).max(100).default(35),
    foodPct: z.coerce.number().min(0).max(100).default(20),
    transportPct: z.coerce.number().min(0).max(100).default(20),
    activitiesPct: z.coerce.number().min(0).max(100).default(15),
    shoppingPct: z.coerce.number().min(0).max(100).default(5),
    emergencyPct: z.coerce.number().min(0).max(100).default(5),
  })
  .optional();

export const tripCreateSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    originName: z.string().trim().min(2, "Starting location is required"),
    originLat: z.number().nullable().optional(),
    originLng: z.number().nullable().optional(),
    destinationName: z.string().trim().min(2, "Primary destination is required"),
    destinationCountry: z.string().trim().nullable().optional(),
    destinationCity: z.string().trim().nullable().optional(),
    destinationLat: z.number().nullable().optional(),
    destinationLng: z.number().nullable().optional(),
    timezone: z.string().trim().max(64).optional(),
    additionalDestinations: z.array(z.any()).optional().default([]),
    isRoundTrip: z.boolean().optional().default(true),

    startDate: tripDate,
    endDate: tripDate,
    flexibleDates: z.boolean().optional().default(false),
    arrivalTime: z.string().nullable().optional(),
    departureTime: z.string().nullable().optional(),

    travellerType: z
      .enum(["SOLO", "COUPLE", "FAMILY", "FRIENDS", "GROUP"])
      .optional()
      .default("SOLO"),
    adultsCount: z.coerce.number().int().min(1).max(50).optional().default(1),
    childrenCount: z.coerce.number().int().min(0).max(50).optional().default(0),

    totalBudget: z.coerce.number().positive("Budget must be greater than 0"),
    currency: z.string().min(3).max(5).optional().default("INR"),
    isPerPersonBudget: z.boolean().optional().default(false),
    travelStyle: z.enum(["BUDGET", "STANDARD", "LUXURY"]).optional().default("STANDARD"),
    includesTransport: z.boolean().optional().default(false),
    includesAccommodation: z.boolean().optional().default(true),
    allocationPrefs: budgetAllocationSchema,

    interests: z.array(z.string()).optional().default([]),
    transportModes: z.array(z.string()).optional().default([]),
    accommodationPrefs: z.array(z.string()).optional().default([]),

    pace: z.enum(["RELAXED", "BALANCED", "PACKED"]).optional().default("BALANCED"),
    accessibilityNeeds: z.string().max(400).nullable().optional(),
    dietaryPrefs: z.array(z.string()).optional().default([]),
    mustVisit: z.array(z.string()).optional().default([]),
    placesToAvoid: z.array(z.string()).optional().default([]),
    maxDailyTravelMinutes: z.coerce.number().int().min(15).max(720).nullable().optional(),
    preferredWakeTime: z.string().nullable().optional(),
    preferredEndTime: z.string().nullable().optional(),
    additionalInstructions: z.string().max(1500).nullable().optional(),
    existingReservations: z.array(existingReservationSchema).max(20).optional().default([]),

    status: tripStatusSchema.optional().default("PLANNING"),
  })
  .refine(
    (data) => {
      const start = new Date(data.startDate);
      const end = new Date(data.endDate);
      return !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end >= start;
    },
    { message: "Return date cannot be earlier than departure date.", path: ["endDate"] }
  );

export const tripUpdateSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  summary: z.string().max(1500).nullable().optional(),
  originName: z.string().trim().min(2).optional(),
  originLat: z.number().nullable().optional(),
  originLng: z.number().nullable().optional(),
  destinationName: z.string().trim().min(2).optional(),
  destinationCountry: z.string().trim().nullable().optional(),
  destinationCity: z.string().trim().nullable().optional(),
  destinationLat: z.number().nullable().optional(),
  destinationLng: z.number().nullable().optional(),
  additionalDestinations: z.array(z.any()).optional(),
  isRoundTrip: z.boolean().optional(),
  status: tripStatusSchema.optional(),
  totalBudget: z.coerce.number().positive().optional(),
  currency: z.string().min(3).max(5).optional(),
  isPerPersonBudget: z.boolean().optional(),
  travelStyle: z.enum(["BUDGET", "STANDARD", "LUXURY"]).optional(),
  includesTransport: z.boolean().optional(),
  includesAccommodation: z.boolean().optional(),
  allocationPrefs: budgetAllocationSchema,
  interests: z.array(z.string()).optional(),
  transportModes: z.array(z.string()).optional(),
  accommodationPrefs: z.array(z.string()).optional(),
  pace: z.enum(["RELAXED", "BALANCED", "PACKED"]).optional(),
  dietaryPrefs: z.array(z.string()).optional(),
  mustVisit: z.array(z.string()).optional(),
  placesToAvoid: z.array(z.string()).optional(),
  maxDailyTravelMinutes: z.coerce.number().int().min(15).max(720).nullable().optional(),
  preferredWakeTime: z.string().nullable().optional(),
  accessibilityNeeds: z.string().max(400).nullable().optional(),
  additionalInstructions: z.string().max(1500).nullable().optional(),
  startDate: tripDate.optional(),
  endDate: tripDate.optional(),
  expectedVersion: z.number().int().optional(),
});

export const tripListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.string().trim().optional(),
  sort: z.enum(["startDate", "budget", "updated", "created"]).optional().default("startDate"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});
