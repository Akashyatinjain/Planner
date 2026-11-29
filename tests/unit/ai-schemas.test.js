import { describe, it, expect } from "vitest";
import { aiItinerarySchema, detectItineraryConflicts, resolveTimeSlot } from "@/lib/ai/schemas";

describe("AI itinerary schemas & conflict detector", () => {
  it("resolves MORNING / AFTERNOON / EVENING slots accurately", () => {
    expect(resolveTimeSlot("08:30")).toBe("MORNING");
    expect(resolveTimeSlot("13:15")).toBe("AFTERNOON");
    expect(resolveTimeSlot("18:45")).toBe("EVENING");
  });

  it("detects overlapping activity times and budget overruns", () => {
    const days = [
      {
        dayNumber: 1,
        activities: [
          { id: "1", title: "Museum", startTime: "09:00", endTime: "11:30", estimatedCost: 1500 },
          { id: "2", title: "Lunch", startTime: "11:00", endTime: "12:30", estimatedCost: 2000 },
        ],
      },
    ];
    const conflicts = detectItineraryConflicts(days, 3000);
    expect(conflicts.some((c) => c.type === "TIME_OVERLAP")).toBe(true);
    expect(conflicts.some((c) => c.type === "BUDGET_OVERRUN")).toBe(true);
  });

  it("validates structured itinerary JSON via Zod", () => {
    const validPayload = {
      tripTitle: "Goa Getaway",
      tripSummary: "Relaxed coastal trip.",
      destination: "Goa, India",
      startDate: "2026-12-10",
      endDate: "2026-12-12",
      currency: "INR",
      travellerCount: 2,
      totalBudget: 20000,
      estimatedTotalCost: 5000,
      budgetBreakdown: { accommodation: 6000, food: 4000 },
      days: [
        {
          dayNumber: 1,
          date: "2026-12-10",
          title: "Arrival",
          activities: [
            {
              title: "Fontainhas Walk",
              location: "Panaji, Goa",
              startTime: "10:00",
              endTime: "12:00",
              durationMinutes: 120,
              estimatedCost: 500,
              verificationStatus: "ESTIMATED",
            },
          ],
        },
      ],
    };

    const parsed = aiItinerarySchema.parse(validPayload);
    expect(parsed.tripTitle).toBe("Goa Getaway");
  });
});
