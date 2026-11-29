import { describe, it, expect } from "vitest";
import { selectAndClusterCandidates } from "@/server/planner/candidate-selector";
import {
  evaluateOpeningHoursForDate,
  resolveDayLocalDate,
  scheduleDayTimeline,
} from "@/server/planner/time-scheduler";
import { calculateDeterministicTripBudget } from "@/server/planner/budget-calculator";
import { validateAndRepairItinerary } from "@/server/planner/constraint-solver";

describe("Phase 6 Deterministic Planner & Constraint Solver", () => {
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
