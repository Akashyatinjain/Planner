import { describe, it, expect } from "vitest";
import { tripCreateSchema } from "@/schemas/trip.schema";
import { itineraryGenerateSchema } from "@/schemas/itinerary.schema";
import { scheduleDayTimeline } from "@/server/planner/time-scheduler";

describe("Destination Arrival & Leaving Time Constraints", () => {
  it("validates clock times and rejects same-day leaving time earlier than reaching time", () => {
    const valid = tripCreateSchema.parse({
      originName: "Delhi",
      destinationName: "Jaipur",
      startDate: "2026-12-20",
      endDate: "2026-12-22",
      totalBudget: 15000,
      arrivalTime: "11:30",
      departureTime: "18:45",
    });
    expect(valid.arrivalTime).toBe("11:30");
    expect(valid.departureTime).toBe("18:45");

    const genParsed = itineraryGenerateSchema.parse({
      arrivalTime: "14:00",
      departureTime: "",
    });
    expect(genParsed.arrivalTime).toBe("14:00");
    expect(genParsed.departureTime).toBeNull();

    expect(() =>
      tripCreateSchema.parse({
        originName: "Delhi",
        destinationName: "Agra",
        startDate: "2026-12-20",
        endDate: "2026-12-20",
        totalBudget: 8000,
        arrivalTime: "16:00",
        departureTime: "15:00",
      })
    ).toThrow(/Leaving time must be later than arrival time/i);
  });

  it("schedules Day 1 after destination arrival buffer and wraps final day before leaving buffer", () => {
    const sampleStops = [
      {
        candidateId: "stop-1",
        name: "Amber Fort",
        category: "Heritage",
        estimatedDurationMin: 90,
        estimatedCost: 500,
        openingHoursText: "08:00 - 18:00",
      },
      {
        candidateId: "stop-2",
        name: "City Palace",
        category: "Culture",
        estimatedDurationMin: 90,
        estimatedCost: 700,
        openingHoursText: "09:30 - 17:30",
      },
    ];

    const day1 = scheduleDayTimeline({
      dayNumber: 1,
      daysCount: 3,
      localDate: "2026-12-20",
      stops: sampleStops,
      trip: {
        destinationCity: "Jaipur",
        arrivalTime: "13:00",
        departureTime: "15:00",
        preferredWakeTime: "08:00",
        preferredEndTime: "21:30",
        transportModes: ["TRAIN"],
        includesAccommodation: true,
        pace: "BALANCED",
      },
    });

    // Arriving 13:00 via train adds +45 min buffer -> all Day 1 stops start >= 13:45 (825 min)
    expect(day1.activities.length).toBeGreaterThan(0);
    for (const act of day1.activities) {
      expect(act.startMinute).toBeGreaterThanOrEqual(13 * 60 + 45);
    }

    const finalDay = scheduleDayTimeline({
      dayNumber: 3,
      daysCount: 3,
      localDate: "2026-12-22",
      stops: sampleStops,
      trip: {
        destinationCity: "Jaipur",
        arrivalTime: "13:00",
        departureTime: "13:30",
        preferredWakeTime: "08:00",
        preferredEndTime: "21:30",
        transportModes: ["FLIGHT"],
        includesAccommodation: true,
        pace: "BALANCED",
      },
    });

    // Leaving 13:30 via flight reserves 150 min departure buffer -> all Final Day stops end <= 11:00 (660 min)
    for (const act of finalDay.activities) {
      expect(act.endMinute).toBeLessThanOrEqual(11 * 60);
    }
  });
});
