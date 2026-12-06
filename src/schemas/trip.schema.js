import { z } from "zod";
import { CURRENCIES } from "@/lib/constants";
import { optionalSafeExternalUrlSchema } from "@/server/security/url-validator";

export const calendarDateSchema = z.string().trim().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value) || !Number.isFinite(Date.parse(value))) return false;
  const date = value.slice(0, 10);
  return new Date(date).toISOString().slice(0, 10) === date;
}, "Enter a valid calendar date.").transform((value) => value.slice(0, 10));

const latitude = z.number().min(-90).max(90).nullable().optional();
const longitude = z.number().min(-180).max(180).nullable().optional();
export const clockTime = z.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time."), z.literal("")])
  .transform((value) => value || null).nullable().optional();
export const MAX_BUDGET_MAJOR = 9_999_999_999.99;
const positiveBudget = z.coerce.number().finite().positive("Budget must be greater than 0").max(MAX_BUDGET_MAJOR);
const additionalDestination = z.union([
  z.string().trim().min(1).max(200),
  z.object({
    name: z.string().trim().min(1).max(200),
    city: z.string().nullable().optional(),
    country: z.string().nullable().optional(),
    latitude,
    longitude,
    timezone: z.string().max(64).nullable().optional(),
    placeReferenceId: z.string().nullable().optional(),
    nights: z.coerce.number().int().min(1).max(30).optional().default(1),
  }),
]);

export const originLocationTypeSchema = z
  .enum(["HOME", "COLLEGE", "OFFICE", "STATION", "AIRPORT", "CUSTOM"])
  .optional()
  .default("HOME");

export const unavailableSlotSchema = z.object({
  id: z.string().min(1).optional(),
  dayNumber: z.coerce.number().int().min(1).max(30).nullable().optional(),
  date: z.union([calendarDateSchema, z.literal("")]).transform((v) => v || null).nullable().optional(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter valid start time."),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter valid end time."),
  label: z.string().trim().min(1).max(120).default("Personal commitment"),
});

export const mealPrefsSchema = z
  .object({
    breakfast: z.enum(["INCLUDED_OR_LOCAL", "QUICK", "SKIP"]).default("INCLUDED_OR_LOCAL"),
    lunch: z.enum(["LOCAL_QUICK", "SITDOWN", "SKIP"]).default("LOCAL_QUICK"),
    snacks: z.enum(["CAFE_OR_STREET", "SKIP"]).default("CAFE_OR_STREET"),
    dinner: z.enum(["LOCAL_SITDOWN", "QUICK", "SKIP"]).default("LOCAL_SITDOWN"),
    includeRestBreak: z.boolean().default(true),
  })
  .optional();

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
  id: z.string().min(1).optional(),
  entityType: z.enum(["ACCOMMODATION", "TRANSPORT", "ACTIVITY"]).default("ACCOMMODATION"),
  title: z.string().trim().min(1).max(120),
  provider: z.string().trim().max(80).optional(),
  confirmationCode: z.string().trim().max(80).optional(),
  date: z.union([calendarDateSchema, z.literal("")]).transform((v) => v || null).nullable().optional(),
  time: clockTime,
  address: z.string().trim().max(250).optional(),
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

const tripFields = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  originName: z.string().trim().min(2, "Starting location is required"),
  originLocationType: originLocationTypeSchema,
  originCountry: z.string().trim().max(80).nullable().optional(),
  originLat: latitude,
  originLng: longitude,
  returnLocationName: z.string().trim().max(200).nullable().optional(),
  returnLat: latitude,
  returnLng: longitude,
  destinationName: z.string().trim().min(2, "Primary destination is required"),
  destinationCountry: z.string().trim().nullable().optional(),
  destinationCity: z.string().trim().nullable().optional(),
  destinationLat: latitude,
  destinationLng: longitude,
  timezone: z.string().trim().max(64).optional(),
  additionalDestinations: z.array(additionalDestination).max(12).optional().default([]),
  isRoundTrip: z.boolean().optional().default(true),

  startDate: calendarDateSchema,
  endDate: calendarDateSchema,
  flexibleDates: z.boolean().optional().default(false),
  originDepartureTime: clockTime,
  arrivalTime: clockTime,
  departureTime: clockTime,
  requiredReturnDate: z.union([calendarDateSchema, z.literal("")]).transform((v) => v || null).nullable().optional(),
  requiredReturnTime: clockTime,

  travellerType: z
    .enum(["SOLO", "COUPLE", "FAMILY", "FRIENDS", "GROUP"])
    .optional()
    .default("SOLO"),
  adultsCount: z.coerce.number().int().min(1).max(50).optional().default(1),
  childrenCount: z.coerce.number().int().min(0).max(50).optional().default(0),

  totalBudget: positiveBudget,
  currency: z.string().trim().toUpperCase()
    .refine((code) => CURRENCIES.some((currency) => currency.code === code), "Choose a supported currency.")
    .optional().default("INR"),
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
  preferredWakeTime: clockTime,
  preferredEndTime: clockTime,
  preferredSleepTime: clockTime,
  unavailableSlots: z.array(unavailableSlotSchema).max(20).optional().default([]),
  mealPrefs: mealPrefsSchema,
  additionalInstructions: z.string().max(1500).nullable().optional(),
  existingReservations: z.array(existingReservationSchema).max(20).optional().default([]),

  status: tripStatusSchema.optional().default("PLANNING"),
});

export const tripCreateSchema = tripFields
  .refine(
    ({ startDate, endDate }) => endDate >= startDate,
    { message: "Return date cannot be earlier than departure date.", path: ["endDate"] }
  )
  .refine(
    ({ startDate, endDate, arrivalTime, departureTime }) =>
      !(startDate === endDate && arrivalTime && departureTime && departureTime <= arrivalTime),
    {
      message: "Leaving time must be later than arrival time on a single-day trip.",
      path: ["departureTime"],
    }
  )
  .refine(
    ({ startDate, requiredReturnDate }) =>
      !requiredReturnDate || requiredReturnDate >= startDate,
    {
      message: "Final return deadline date cannot be earlier than departure date.",
      path: ["requiredReturnDate"],
    }
  );

export const tripUpdateSchema = tripFields.partial().extend({
  summary: z.string().max(1500).nullable().optional(),
  expectedVersion: z.number().int().optional(),
});

export const tripListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.string().trim().optional(),
  sort: z.enum(["startDate", "budget", "updated", "created"]).optional().default("startDate"),
  page: z.coerce.number().int().min(1).max(10000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});
