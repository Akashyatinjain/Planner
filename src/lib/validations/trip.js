import { z } from "zod";

const tripDate = z.string().refine((value) => Number.isFinite(Date.parse(value)), "Enter a valid date.");
export const tripStatusSchema = z.enum(["DRAFT", "PLANNING", "UPCOMING", "ACTIVE", "COMPLETED", "CANCELLED"]);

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
    additionalInstructions: z.string().max(1500).nullable().optional(),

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
  status: tripStatusSchema.optional(),
  totalBudget: z.coerce.number().positive().optional(),
  currency: z.string().min(3).max(5).optional(),
  pace: z.enum(["RELAXED", "BALANCED", "PACKED"]).optional(),
  startDate: tripDate.optional(),
  endDate: tripDate.optional(),
  expectedVersion: z.number().int().optional(),
});
