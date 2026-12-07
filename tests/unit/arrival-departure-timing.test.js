import { describe, it, expect } from "vitest";
import { tripCreateSchema } from "@/schemas/trip.schema";
import { itineraryGenerateSchema } from "@/schemas/itinerary.schema";
import { buildDoorToDoorJourneyPlan } from "@/server/planner/journey-planner";
import { evaluateOpeningHoursForDate, scheduleDayTimeline } from "@/server/planner/time-scheduler";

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

describe("Travel windows used by generation", () => {
  const trip = {
    originName: "Delhi",
    destinationName: "Jaipur",
    destinationCity: "Jaipur",
    startDate: "2026-12-20",
    endDate: "2026-12-22",
    timezone: "Asia/Kolkata",
    originDepartureTime: "23:15",
    arrivalDate: "2026-12-21",
    arrivalTime: "05:30",
    departureTime: "09:00",
    includesTransport: true,
    transportModes: ["TRAIN"],
  };
  const transportData = {
    estimatedDistanceKm: 280,
    options: [{ mode: "TRAIN", estimatedDurationHours: 4, estimatedFarePerPersonInr: 500 }],
  };
  const candidate = { name: "Museum", candidateId: "museum", estimatedDurationMin: 75 };

  it("splits an overnight travel window at midnight and starts visits on the stated arrival date", () => {
    const journeyPlan = buildDoorToDoorJourneyPlan({ trip, transportData, daysCount: 3 });
    const buildDay = (dayNumber, localDate) =>
      scheduleDayTimeline({
        trip,
        journeyPlan,
        dayNumber,
        localDate,
        daysCount: 3,
        stops: [candidate],
      });
    expect(buildDay(1, "2026-12-20").activities).toMatchObject([
      { anchorType: "OUTBOUND_TRANSIT",
        title: "Travel to Jaipur", startTime: "23:15", endTime: "24:00", durationMinutes: 45 },
    ]);
    expect(
      buildDay(2, "2026-12-21").activities.find((act) => act.candidateId === "museum").startMinute
    ).toBeGreaterThanOrEqual(510);
    expect(
      buildDay(3, "2026-12-22").activities.every((act) => act.activityType === "TRANSPORTATION")
    ).toBe(true);
    expect(journeyPlan.transportSegmentSeeds[0]).toMatchObject({
      legType: "OUTBOUND",
      isOvernight: true,
      departAtUtc: new Date("2026-12-20T17:45:00Z"),
      arriveAtUtc: new Date("2026-12-21T00:00:00Z"),
    });
  });

  it("rejects a fixed departure that cannot meet the dated return deadline", () => {
    expect(() =>
      buildDoorToDoorJourneyPlan({
        trip: {
          ...trip,
          departureTime: "19:00",
          requiredReturnDate: "2026-12-22",
          requiredReturnTime: "20:00",
        },
        transportData,
        daysCount: 3,
      })
    ).toThrow(/do not leave enough time/i);
  });

  it("preserves an early return deadline instead of scheduling next-day visits", () => {
    const journeyPlan = buildDoorToDoorJourneyPlan({
      trip: {
        ...trip,
        arrivalDate: null,
        originDepartureTime: null,
        departureTime: null,
        requiredReturnTime: "02:00",
      },
      transportData,
      daysCount: 3,
    });
    expect(journeyPlan.returnDepartDayNumber).toBe(2);
    expect(journeyPlan.assumptions.join(" ")).toContain("2026-12-21 21:10");
    expect(journeyPlan.windows.get(3).endMinute).toBeLessThan(0);
    expect(journeyPlan.transportSegmentSeeds[1]).toMatchObject({
      legType: "RETURN",
      departAtUtc: new Date("2026-12-21T15:40:00Z"),
      arriveAtUtc: new Date("2026-12-21T20:10:00Z"),
    });
  });

  it("waits until a second opening window when the visit and queue cannot fit before a closure", () => {
    const day = scheduleDayTimeline({
      dayNumber: 2,
      daysCount: 3,
      localDate: "2026-12-21",
      trip: {
        preferredWakeTime: "11:15",
        preferredEndTime: "18:00",
        includesAccommodation: false,
        mealPrefs: { lunch: "SKIP" },
      },
      stops: [
        {
          ...candidate,
          queueTimeMin: 15,
          openingHoursText: "Monday: 9:00 AM–12:00 PM, 2:00 PM–5:00 PM | Tuesday: Open 24 hours",
        },
      ],
    });
    expect(day.activities.find((act) => act.candidateId === "museum")).toMatchObject({
      startTime: "14:00",
      endTime: "15:30",
    });
    expect(
      evaluateOpeningHoursForDate({
        openingHoursText: "Monday: 9:00 AM–5:00 PM | Tuesday: Open 24 hours",
        localDate: "2026-12-23",
      }).status
    ).toBe("UNVERIFIED");
  });
});
