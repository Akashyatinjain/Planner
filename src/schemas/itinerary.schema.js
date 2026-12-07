import { z } from "zod";
import { optionalSafeExternalUrlSchema } from "@/server/security/url-validator";
import { clockTime, optionalCalendarDate } from "@/schemas/trip.schema";

export const itineraryGenerateSchema = z.object({
  dayNumber: z.number().int().min(1).nullable().optional(),
  originDepartureTime: clockTime,
  arrivalDate: optionalCalendarDate,
  arrivalTime: clockTime,
  departureTime: clockTime,
  requiredReturnDate: optionalCalendarDate,
  requiredReturnTime: clockTime,
});

export const itineraryPatchSchema = z.object({
  summary: z.string().max(1500).nullable().optional(),
  warnings: z.array(z.string()).max(30).optional(),
  assumptions: z.array(z.string()).max(30).optional(),
  expectedVersion: z.number().int().optional(),
});

export const itineraryOptimizeSchema = z.object({
  dayId: z.string().min(1),
  mode: z.enum(["DRIVING", "WALKING", "CYCLING", "TRANSIT"]).optional().default("DRIVING"),
  commit: z.boolean().optional().default(true),
  expectedVersion: z.number().int().optional(),
});

export const itineraryRestoreSchema = z.object({
  versionId: z.string().min(1),
});

export const activityCreateSchema = z.object({
  dayId: z.string().min(1),
  title: z.string().trim().min(2).max(160),
  description: z.string().max(1500).nullable().optional(),
  activityType: z.string().max(50).optional().default("SIGHTSEEING"),
  placeReferenceId: z.string().nullable().optional(),
  placeId: z.string().nullable().optional(),
  locationName: z.string().trim().min(2).max(250),
  address: z.string().max(300).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  startTime: z.string().optional().default("10:00"),
  endTime: z.string().optional().default("11:30"),
  durationMinutes: z.coerce.number().int().min(10).max(720).optional().default(90),
  estimatedCost: z.coerce.number().nonnegative().optional().default(0),
  transportationMode: z.string().optional().default("DRIVING"),
  openingHours: z.string().max(250).nullable().optional(),
  bookingUrl: optionalSafeExternalUrlSchema,
  notes: z.string().max(2000).nullable().optional(),
  isLocked: z.boolean().optional().default(false),
});

export const activityUpdateSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().max(1500).nullable().optional(),
  locationName: z.string().trim().min(2).max(250).optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  durationMinutes: z.coerce.number().int().min(10).max(720).optional(),
  estimatedCost: z.coerce.number().nonnegative().optional(),
  transportationMode: z.string().optional(),
  notes: z.string().max(2000).nullable().optional(),
  isCompleted: z.boolean().optional(),
  isLocked: z.boolean().optional(),
  delayMinutes: z.coerce.number().int().min(-180).max(600).optional(),
  actualStartTime: clockTime,
  actualEndTime: clockTime,
  bookingUrl: optionalSafeExternalUrlSchema,
  expectedVersion: z.number().int().optional(),
});

export const itineraryDelaySchema = z.object({
  dayId: z.string().min(1),
  fromActivityId: z.string().min(1).optional(),
  delayMinutes: z.coerce.number().int().min(-120).max(360),
  reason: z.string().trim().max(240).optional(),
  expectedVersion: z.number().int().optional(),
});

export const activityReorderSchema = z.object({
  dayId: z.string().min(1),
  orderedActivityIds: z.array(z.string().min(1)).min(1),
  targetDayId: z.string().min(1).optional(),
  activityId: z.string().min(1).optional(),
}).refine(
  ({ targetDayId, activityId }) => Boolean(targetDayId) === Boolean(activityId),
  { message: "Moving an activity requires both its ID and a destination day.", path: ["targetDayId"] }
);
