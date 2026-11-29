import { z } from "zod";

export const aiActivitySchema = z.object({
  title: z.string().min(2),
  description: z.string().default(""),
  activityType: z.string().default("SIGHTSEEING"),
  placeId: z.string().nullable().default(null),
  location: z.string().min(2),
  latitude: z.number().nullable().default(null),
  longitude: z.number().nullable().default(null),
  startTime: z.string().default("09:00"),
  endTime: z.string().default("11:00"),
  durationMinutes: z.number().int().positive().default(90),
  estimatedCost: z.number().nonnegative().default(0),
  costBasis: z.string().default("Estimated average cost"),
  transportationMode: z.string().default("WALKING"),
  distanceFromPrevious: z.number().nonnegative().nullable().default(null),
  estimatedTravelTime: z.number().nonnegative().nullable().default(null),
  bookingUrl: z.string().nullable().default(null),
  sourceReferences: z.array(z.string()).default([]),
  verificationStatus: z.enum(["VERIFIED", "ESTIMATED", "UNAVAILABLE"]).default("ESTIMATED"),
  openingHours: z.string().nullable().default(null),
});

export const aiDaySchema = z.object({
  dayNumber: z.number().int().positive(),
  date: z.string(),
  title: z.string().min(2),
  description: z.string().default(""),
  estimatedCost: z.number().nonnegative().default(0),
  estimatedTravelTime: z.number().nonnegative().default(0),
  activities: z.array(aiActivitySchema).min(1),
});

export const aiItinerarySchema = z.object({
  tripTitle: z.string().min(2),
  tripSummary: z.string().min(5),
  destination: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  currency: z.string().default("INR"),
  travellerCount: z.number().int().positive(),
  totalBudget: z.number().nonnegative(),
  estimatedTotalCost: z.number().nonnegative(),
  budgetBreakdown: z.object({
    accommodation: z.number().nonnegative().default(0),
    transportation: z.number().nonnegative().default(0),
    food: z.number().nonnegative().default(0),
    activities: z.number().nonnegative().default(0),
    localTravel: z.number().nonnegative().default(0),
    miscellaneous: z.number().nonnegative().default(0),
  }),
  days: z.array(aiDaySchema).min(1),
  recommendations: z.array(z.string()).default([]),
  packingList: z
    .array(
      z.object({
        item: z.string(),
        category: z.string().default("Essentials"),
      })
    )
    .default([]),
  travelTips: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
  assumptions: z.array(z.string()).default([]),
});

function timeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== "string") return null;
  const match = hhmm.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Determine time slot bucket from HH:MM start time.
 */
export function resolveTimeSlot(startTime) {
  const mins = timeToMinutes(startTime);
  if (mins === null) return "MORNING";
  if (mins < 12 * 60) return "MORNING";
  if (mins < 17 * 60) return "AFTERNOON";
  return "EVENING";
}

/**
 * Detect scheduling overlaps within each day and overall budget exceedance.
 */
export function detectItineraryConflicts(days, totalBudget) {
  const conflicts = [];
  let calculatedTotal = 0;

  for (const day of days) {
    const acts = [...(day.activities || [])].sort((a, b) => {
      const ma = timeToMinutes(a.startTime) ?? 0;
      const mb = timeToMinutes(b.startTime) ?? 0;
      return ma - mb;
    });

    for (let i = 0; i < acts.length; i++) {
      calculatedTotal += Number(acts[i].estimatedCost || 0);
      if (i === 0) continue;
      const prevEnd = timeToMinutes(acts[i - 1].endTime);
      const currStart = timeToMinutes(acts[i].startTime);
      if (prevEnd !== null && currStart !== null && currStart < prevEnd) {
        conflicts.push({
          type: "TIME_OVERLAP",
          dayNumber: day.dayNumber,
          activityIds: [acts[i - 1].id, acts[i].id].filter(Boolean),
          message: `Day ${day.dayNumber}: "${acts[i].title}" (${acts[i].startTime}) overlaps with "${acts[i - 1].title}" (ends ${acts[i - 1].endTime}).`,
        });
      }
    }
  }

  if (totalBudget > 0 && calculatedTotal > totalBudget) {
    conflicts.push({
      type: "BUDGET_OVERRUN",
      message: `Estimated itinerary activities cost (${Math.round(calculatedTotal)}) exceeds your allocated budget (${Math.round(totalBudget)}).`,
    });
  }

  return conflicts;
}
