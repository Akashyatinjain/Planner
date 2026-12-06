import { describe, expect, it } from "vitest";
import {
  assignMultiCityDayPlans,
  buildDoorToDoorJourneyPlan,
} from "@/server/planner/journey-planner";
import { generatePersonalizedChecklist } from "@/server/planner/checklist-generator";
import { scheduleDayTimeline, resolveDayLocalDate } from "@/server/planner/time-scheduler";
import { validateAndRepairItinerary } from "@/server/planner/constraint-solver";
import { weatherIntegrationService } from "@/server/integrations/weather/weather.service";
import { tripCreateSchema } from "@/schemas/trip.schema";

describe("Intelligent Door-to-Door Journey & Constraint Engine", () => {
  it("validates extended Section 2 schemas cleanly", () => {
    const parsed = tripCreateSchema.parse({
      originName: "Hostel, IIT Bombay",
      originLocationType: "COLLEGE",
      returnLocationName: "IIT Bombay Main Gate",
      destinationName: "Lonavala, Maharashtra",
      additionalDestinations: [{ name: "Panchgani", nights: 1 }],
      startDate: "2026-10-09",
      endDate: "2026-10-11",
      originDepartureTime: "18:00",
      requiredReturnDate: "2026-10-12",
      requiredReturnTime: "08:00",
      preferredWakeTime: "07:30",
      preferredEndTime: "21:00",
      preferredSleepTime: "22:30",
      totalBudget: 12000,
      currency: "INR",
      transportModes: ["TRAIN"],
      unavailableSlots: [{ dayNumber: 1, startTime: "20:00", endTime: "21:00", label: "Team check-in" }],
      mealPrefs: { breakfast: "INCLUDED_OR_LOCAL", lunch: "LOCAL_QUICK", snacks: "CAFE_OR_STREET", dinner: "LOCAL_SITDOWN", includeRestBreak: true },
    });

    expect(parsed.originLocationType).toBe("COLLEGE");
    expect(parsed.requiredReturnTime).toBe("08:00");
    expect(parsed.additionalDestinations[0].nights).toBe(1);
    expect(parsed.unavailableSlots).toHaveLength(1);
  });

  it("solves backwards from Monday 08:00 AM return deadline across overnight transit", () => {
    const trip = {
      originName: "Delhi, India",
      originLocationType: "COLLEGE",
      returnLocationName: "North Campus College, Delhi",
      originLat: 28.68,
      originLng: 77.21,
      destinationName: "Manali, Himachal Pradesh",
      destinationLat: 32.24,
      destinationLng: 77.19,
      startDate: new Date("2026-11-06"),
      endDate: new Date("2026-11-08"),
      localStartDate: "2026-11-06",
      localEndDate: "2026-11-08",
      requiredReturnDate: new Date("2026-11-09"),
      requiredReturnTime: "08:00",
      durationDays: 3,
      adultsCount: 2,
      childrenCount: 0,
      currency: "INR",
      transportModes: ["BUS"],
      includesTransport: true,
      includesAccommodation: true,
      travelStyle: "BUDGET",
      pace: "BALANCED",
      preferredWakeTime: "07:30",
      preferredEndTime: "21:30",
      isRoundTrip: true,
    };

    const plan = buildDoorToDoorJourneyPlan({
      trip,
      resolvedDestination: { resolvedCity: "Manali", resolvedLat: 32.24, resolvedLng: 77.19, resolvedCountry: "India" },
      transportData: {
        estimatedDistanceKm: 510,
        options: [{ mode: "BUS", estimatedDurationHours: 11, estimatedFarePerPersonInr: 1300, isPerPerson: true }],
      },
      staysData: { results: [{ tier: "BUDGET", name: "Manali Hostel", estimatedNightlyRate: 1200, estimatedTotalCost: 2400 }] },
      daysCount: 3,
    });

    expect(plan.lastDaySightseeingCutoffMin).toBeLessThanOrEqual(20 * 60);
    expect(plan.returnDepartDayNumber).toBe(3);
    expect(plan.returnArrivesNextDay).toBe(true);
    expect(plan.transportSegmentSeeds.some((s) => s.direction === "RETURN")).toBe(true);
    expect(plan.assumptions.some((a) => a.includes("Solved backwards"))).toBe(true);
  });

  it("allocates multi-city 7-day stays with transition days cleanly", () => {
    const dayPlans = assignMultiCityDayPlans({
      trip: { destinationName: "Jaipur, Rajasthan" },
      resolvedDestination: { resolvedLat: 26.91, resolvedLng: 75.78 },
      additionalDestinations: [
        { name: "Jodhpur", nights: 2, latitude: 26.23, longitude: 73.02 },
        { name: "Jaisalmer", nights: 2, latitude: 26.91, longitude: 70.91 },
      ],
      daysCount: 7,
    });

    expect(dayPlans).toHaveLength(7);
    expect(dayPlans.filter((d) => d.cityName === "Jaipur")).toHaveLength(3);
    expect(dayPlans.filter((d) => d.cityName === "Jodhpur")).toHaveLength(2);
    expect(dayPlans.filter((d) => d.cityName === "Jaisalmer")).toHaveLength(2);
    expect(dayPlans.filter((d) => d.isTransitionDay)).toHaveLength(2);
  });

  it("respects late Day 1 arrival, unavailable user slots, and breakfast/lunch/snacks/dinner prefs", () => {
    const timeline = scheduleDayTimeline({
      dayNumber: 1,
      daysCount: 2,
      localDate: resolveDayLocalDate("2026-10-10", 1),
      trip: {
        destinationName: "Jaipur, India",
        preferredWakeTime: "08:00",
        preferredEndTime: "22:00",
        arrivalTime: "18:30",
        pace: "BALANCED",
        travelStyle: "STANDARD",
        adultsCount: 1,
        childrenCount: 0,
        currency: "INR",
        unavailableSlots: [{ dayNumber: 1, startTime: "20:00", endTime: "20:30", label: "Call Home" }],
      },
      stops: [
        { candidateId: "fort", name: "Amber Fort", latitude: 26.98, longitude: 75.85, openingHoursText: "09:00-17:00", estimatedDurationMin: 90, estimatedCost: 200 },
      ],
    });

    expect(timeline.dayType).toBe("ARRIVAL");
    expect(timeline.activities.some((a) => a.title.includes("Amber Fort"))).toBe(false);
    expect(timeline.activities.some((a) => a.title.includes("Call Home"))).toBe(true);
    expect(timeline.activities.some((a) => a.activityType === "FOOD")).toBe(true);
  });

  it("auto-trims expensive optional stops on severe budget shortfall and refreshes route distances", () => {
    const trip = {
      originName: "Delhi",
      destinationName: "Jaipur",
      totalBudget: 2500,
      totalBudgetMinor: 250000n,
      durationDays: 1,
      adultsCount: 1,
      childrenCount: 0,
      currency: "INR",
      travelStyle: "BUDGET",
      includesAccommodation: false,
      includesTransport: false,
    };
    const days = [
      {
        dayNumber: 1,
        localDate: "2026-10-10",
        activities: [
          {
            candidateId: "a1",
            title: "Paid Balloon Safari",
            priority: "OPTIONAL",
            activityType: "ADVENTURE",
            startTime: "09:00",
            endTime: "10:30",
            startMinute: 540,
            endMinute: 630,
            durationMinutes: 90,
            estimatedCost: 5000,
            latitude: 26.9,
            longitude: 75.8,
            isLocked: false,
          },
          {
            candidateId: "a2",
            title: "Hawa Mahal Walk",
            priority: "MUST_VISIT",
            activityType: "CULTURE",
            startTime: "11:00",
            endTime: "12:00",
            startMinute: 660,
            endMinute: 720,
            durationMinutes: 60,
            estimatedCost: 100,
            latitude: 26.92,
            longitude: 75.82,
            distanceFromPrevKm: 9.5,
            travelTimeFromPrevMin: 25,
            isLocked: false,
          },
        ],
      },
    ];
    const candidates = [
      { candidateId: "a1", name: "Paid Balloon Safari" },
      { candidateId: "a2", name: "Hawa Mahal Walk" },
    ];

    const repaired = validateAndRepairItinerary({ trip, days, candidates });
    const titles = repaired.days[0].activities.map((a) => a.title);
    expect(titles).not.toContain("Paid Balloon Safari");
    expect(titles).toContain("Hawa Mahal Walk");
    expect(repaired.days[0].activities[0].distanceFromPrevKm).toBe(0);
    expect(repaired.alternatives.some((msg) => msg.includes("Automatically trimmed"))).toBe(true);
  });

  it("generates role-aware mandatory/optional checklist and honest seasonal weather beyond 5 days", async () => {
    const items = generatePersonalizedChecklist({
      trip: {
        destinationName: "Leh, Ladakh",
        originLocationType: "COLLEGE",
        durationDays: 5,
        transportModes: ["MOTORCYCLE", "FLIGHT"],
        interests: ["Adventure"],
        requiredReturnTime: "08:00",
        startDate: "2026-12-20",
      },
      days: [{ activities: [{ title: "Pangong Permit", bookingRequired: true }] }],
    });

    expect(items.some((i) => i.category === "DOCUMENTS" && i.label.includes("Inner Line Permit"))).toBe(true);
    expect(items.some((i) => i.label.includes("College / Student ID"))).toBe(true);
    expect(items.some((i) => i.label.includes("Driving Licence"))).toBe(true);
    expect(items.some((i) => i.label.includes("Thermal Layers"))).toBe(true);

    const weather = await weatherIntegrationService.getWeather({
      latitude: 34.15,
      longitude: 77.57,
      startDate: "2027-01-15",
      endDate: "2027-01-20",
    });
    expect(weather.available).toBe(false);
    expect(weather.forecastStatus).toBe("OUT_OF_HORIZON");
    expect(weather.seasonalOutlook?.verificationStatus).toBe("SEASONAL_OUTLOOK");
    expect(weather.seasonalOutlook?.weatherRisk).toBe("COLD_SNOW_RISK");
  });
});
