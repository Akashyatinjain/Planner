import { describe, it, expect } from "vitest";
import { selectAndClusterCandidates } from "@/server/planner/candidate-selector";
import {
  evaluateOpeningHoursForDate,
  resolveDayLocalDate,
  scheduleDayTimeline,
} from "@/server/planner/time-scheduler";
import { calculateDeterministicTripBudget } from "@/server/planner/budget-calculator";
import { validateAndRepairItinerary } from "@/server/planner/constraint-solver";
import { optimizeClusterRoute } from "@/server/planner/route-optimizer";
import { getUdaipurGuide } from "@/server/planner/udaipur-guide";

describe("Phase 6 Deterministic Planner & Constraint Solver", () => {
  it("builds four distinct, costed Udaipur days without live places or AI", async () => {
    const trip = {
      originName: "Jaipur, India",
      destinationCity: "Udaipur",
      destinationName: "Udaipur, India",
      startDate: "2026-12-17",
      currency: "INR",
      adultsCount: 2,
      durationDays: 4,
      pace: "BALANCED",
      travelStyle: "STANDARD",
      preferredWakeTime: "07:00",
      totalBudget: 30000,
      includesTransport: true,
      includesAccommodation: true,
      transportModes: ["TRAIN"],
      mustVisit: ["Lake Pichola"],
      interests: ["History", "Nature"],
    };
    const candidates = getUdaipurGuide(trip.destinationName, (price) => price * trip.adultsCount);
    const { buckets } = selectAndClusterCandidates({ candidates, trip, daysCount: 4, maxPerDay: 4 });
    const days = [];
    for (const bucket of buckets) {
      const route = await optimizeClusterRoute(bucket.places, {
        transportModes: bucket.dayNumber === 1 ? ["WALKING"] : ["CAR"],
        preserveOrder: true,
        deferPolyline: true,
      });
      const day = scheduleDayTimeline({
        trip, dayNumber: bucket.dayNumber, daysCount: trip.durationDays,
        localDate: resolveDayLocalDate(trip.startDate, bucket.dayNumber),
        stops: route.orderedStops, travelBetween: route.travelBetween, mode: route.mode,
      });
      expect(day.activities.filter((activity) => activity.candidateId)).toHaveLength(4);
      expect(day.activities.filter((activity) => activity.activityType === "FOOD").length).toBeGreaterThanOrEqual(2);
      days.push(day);
    }
    const solved = validateAndRepairItinerary({
      trip, days, candidates,
      stays: { currency: "INR", results: [{ tier: "STANDARD", estimatedNightlyRate: 2500 }] },
      transport: { options: [{ mode: "TRAIN", isPerPerson: true, estimatedFarePerPersonInr: 650 }] },
    });
    expect(solved.validation.violations).toEqual([]);
    const stops = solved.days.flatMap((day) => day.activities.filter((act) => act.candidateId));
    expect(new Set(stops.map((stop) => stop.candidateId)).size).toBe(16);
    expect(stops.find((stop) => stop.title.includes("Monsoon Palace")).startMinute).toBeGreaterThanOrEqual(945);
    expect(stops.find((stop) => stop.title.includes("Boat Ride")).estimatedCost).toBe(2000);

    const { breakdownMinor: cost, dailyCosts } = solved.budgetSummary;
    expect(cost.accommodation).toBe(750000);
    expect(cost.outboundTransport).toBe(130000);
    expect(cost.returnTransport).toBe(130000);
    expect(cost.food).toBe(1200000);
    expect(cost.activities).toBe(stops.reduce((sum, stop) => sum + stop.estimatedCost * 100, 0));
    expect(cost.localTransport).toBeGreaterThan(0);
    expect(dailyCosts.reduce((sum, day) => sum + day.totalMinor, 0)).toBe(cost.food + cost.activities + cost.localTransport);
    expect(solved.budgetSummary.estimatedTotalMinor).toBe(
      cost.accommodation + cost.transportation + cost.food + cost.activities + cost.taxesAndFees + cost.emergency
    );

    const regenerated = validateAndRepairItinerary({ trip, days: [days[1]], candidates, unchangedDays: [days[0], ...days.slice(2)] });
    expect(regenerated.budgetSummary.breakdownMinor.activities).toBe(cost.activities);
  });

  it("deduplicates places, honors avoid/Jain filters, prioritizes must-visits, and clusters by day", () => {
    const candidates = [
      { candidateId: "c1", name: "Solang Valley", category: "Adventure", latitude: 32.31, longitude: 77.15, verificationStatus: "VERIFIED" },
      { candidateId: "c1-dup", name: "Solang Valley", category: "Adventure", latitude: 32.3102, longitude: 77.1502, verificationStatus: "VERIFIED" },
      { candidateId: "c2", name: "Hadimba Temple", category: "Religious places", latitude: 32.24, longitude: 77.18, verificationStatus: "VERIFIED" },
      { candidateId: "c3", name: "Crowded Mall Steakhouse", category: "restaurant", categories: ["food"], latitude: 32.25, longitude: 77.19, verificationStatus: "VERIFIED" },
      { candidateId: "c4", name: "Crowded Mall", category: "Shopping", latitude: 32.25, longitude: 77.19, verificationStatus: "VERIFIED" },
    ];

    const res = selectAndClusterCandidates({
      candidates,
      trip: {
        mustVisit: ["Hadimba"],
        placesToAvoid: ["Crowded Mall"],
        dietaryPrefs: ["Jain"],
        interests: ["Adventure", "Religious places"],
        destinationLat: 32.2432,
        destinationLng: 77.1892,
      },
      daysCount: 2,
    });

    const names = res.selected.map((s) => s.name);
    expect(names).toContain("Solang Valley");
    expect(names).toContain("Hadimba Temple");
    expect(names.filter((n) => n === "Solang Valley")).toHaveLength(1);
    expect(names.some((n) => n.includes("Crowded Mall"))).toBe(false);
    expect(res.unmatchedMustVisits).toHaveLength(0);
  });

  it("parses opening hours and weekly closed days cleanly in destination local dates", () => {
    const dateStr = resolveDayLocalDate("2026-12-14", 1); // 2026-12-14 is Monday
    expect(dateStr).toBe("2026-12-14");

    const closedMon = evaluateOpeningHoursForDate({
      openingHoursText: "Tu-Su 09:00-17:00",
      localDate: "2026-12-14",
    });
    expect(closedMon.isOpenDay).toBe(false);

    const openTue = evaluateOpeningHoursForDate({
      openingHoursText: "Tu-Su 09:00-17:00",
      localDate: "2026-12-15",
    });
    expect(openTue.isOpenDay).toBe(true);
    expect(openTue.openMinute).toBe(540);
    expect(openTue.closeMinute).toBe(1020);
  });

  it("calculates deterministic minor-unit trip budgets without LLM arithmetic", () => {
    const budget = calculateDeterministicTripBudget({
      trip: {
        currency: "INR",
        adultsCount: 3,
        childrenCount: 1,
        durationDays: 5,
        travelStyle: "STANDARD",
        totalBudget: 40000,
        totalBudgetMinor: 4000000,
        includesAccommodation: true,
        includesTransport: true,
        isRoundTrip: true,
        transportModes: ["TRAIN"],
      },
      days: [
        { activities: [{ activityType: "SIGHTSEEING", estimatedCost: 500 }] },
      ],
    });

    expect(budget.nights).toBe(4);
    expect(budget.roomsRequired).toBe(2);
    expect(budget.breakdownMinor.accommodation).toBe(3800 * 100 * 4 * 2);
    expect(budget.breakdownMinor.outboundTransport).toBe(budget.breakdownMinor.returnTransport);
    expect(budget.perPersonMinor).toBe(Math.round(budget.estimatedTotalMinor / 4));
  });

  it("uses a quoted group vehicle allowance once per requested leg", () => {
    const { breakdownMinor } = calculateDeterministicTripBudget({
      trip: {
        adultsCount: 4, includesTransport: true, isRoundTrip: true, transportModes: ["CAR"],
        originName: "Jaipur", destinationName: "Udaipur",
      },
      transport: { options: [{ mode: "CAR", isPerPerson: false, estimatedFarePerGroupInr: 3100 }] },
    });
    expect(breakdownMinor.outboundTransport).toBe(310000);
    expect(breakdownMinor.returnTransport).toBe(310000);
  });

  it("repairs overlapping activity timings and flags ungrounded places cleanly", () => {
    const trip = {
      currency: "INR",
      adultsCount: 2,
      childrenCount: 0,
      durationDays: 1,
      travelStyle: "STANDARD",
      totalBudget: 15000,
      preferredWakeTime: "08:30",
      mustVisit: [],
    };
    const candidates = [
      { candidateId: "c1", name: "Solang Valley", latitude: 32.31, longitude: 77.15 },
      { candidateId: "c2", name: "Vashisht Springs", latitude: 32.26, longitude: 77.18 },
    ];
    const timeline = scheduleDayTimeline({
      dayNumber: 1,
      daysCount: 1,
      localDate: "2026-12-15",
      stops: [
        { candidateId: "c1", name: "Solang Valley", estimatedDurationMin: 90, estimatedCost: 300 },
        { candidateId: "c2", name: "Vashisht Springs", estimatedDurationMin: 60, estimatedCost: 0, travelTimeFromPrevMin: 20 },
      ],
      trip,
    });

    // Deliberately inject an overlap + hallucinated place
    timeline.activities[1].startMinute = timeline.activities[0].startMinute + 15;
    timeline.activities.push({
      candidateId: "fake-999",
      title: "Invented Palace",
      startMinute: 800,
      endMinute: 860,
      startTime: "13:20",
      endTime: "14:20",
      estimatedCost: 0,
      isLocked: false,
    });

    const solved = validateAndRepairItinerary({
      trip,
      days: [timeline],
      candidates,
    });

    expect(solved.validation.valid).toBe(true);
    expect(solved.days[0].activities.some((a) => a.title === "Invented Palace")).toBe(false);
    expect(solved.days[0].activities[1].startMinute).toBeGreaterThanOrEqual(
      solved.days[0].activities[0].endMinute
    );
  });
});
