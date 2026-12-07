import { haversineDistanceKm } from "@/lib/recommendations";
import { formatMinutesToTime, resolveTimeSlotFromMinute } from "./time-scheduler";
import { calculateDeterministicTripBudget } from "./budget-calculator";
import { validateGeneratedItinerary } from "./itinerary-validator";

function refreshDayDistancesSync(day) {
  let prevPhysical = null;
  let totalDist = 0;
  for (let i = 0; i < day.activities.length; i++) {
    const act = day.activities[i];
    act.sortOrder = i;
    const isRouteStop =
      act.latitude != null &&
      act.longitude != null &&
      (act.candidateId != null ||
        !["FOOD", "RELAXATION", "ACCOMMODATION", "TRANSPORTATION"].includes(act.activityType));
    if (isRouteStop) {
      if (prevPhysical) {
        const km = haversineDistanceKm(
          prevPhysical.latitude,
          prevPhysical.longitude,
          act.latitude,
          act.longitude
        );
        if (km != null) {
          act.distanceFromPrevKm = Math.round(km * 100) / 100;
          act.travelTimeFromPrevMin = Math.max(5, Math.round(km * 2.5 + 8));
          totalDist += act.distanceFromPrevKm;
        }
      } else {
        act.distanceFromPrevKm = 0;
        act.travelTimeFromPrevMin = 0;
      }
      prevPhysical = act;
    } else if (!act.candidateId) {
      act.distanceFromPrevKm = null;
      act.travelTimeFromPrevMin = 0;
    }
  }
  day.routeDistanceKm = Math.round(totalDist * 100) / 100;
}

/**
 * Bounded deterministic repair loop (max 3 passes).
 * Fixes overlapping slots, closed days, avoided places, daily travel caps,
 * and trims optional paid items when low-budget constraints apply without touching locked pins.
 */
export function validateAndRepairItinerary({
  trip,
  days,
  candidates,
  stays,
  transport,
  unchangedDays = [],
  destinationNights,
  transportSegments,
  refreshRoutes = refreshDayDistancesSync,
}) {
  const currentDays = days.map((day) => ({ ...day, activities: day.activities.map((activity) => ({ ...activity })) }));
  const priceTrip = () => calculateDeterministicTripBudget({ trip, days: [...currentDays, ...unchangedDays], stays, transport, destinationNights, transportSegments });
  const validateTrip = (budgetSummary) => validateGeneratedItinerary({
    trip, days: currentDays, candidates, budgetSummary, unchangedDays,
  });
  if (refreshRoutes !== refreshDayDistancesSync) currentDays.forEach(refreshRoutes);
  let budgetSummary = priceTrip();
  let report = validateTrip(budgetSummary);

  for (let pass = 0; pass < 3 && !report.valid; pass++) {
    let changed = false;

    for (const v of report.violations) {
      const day = currentDays.find((d) => d.dayNumber === v.dayNumber);
      if (!day) continue;

      if (!day.window && (v.code === "TIME_OVERLAP" || v.code === "INSUFFICIENT_TRAVEL_TIME")) {
        // Shift unlocked subsequent activities forward monotonically
        day.activities.sort((a, b) => (a.startMinute ?? 0) - (b.startMinute ?? 0));
        for (let i = 1; i < day.activities.length; i++) {
          const prev = day.activities[i - 1];
          const curr = day.activities[i];
          if (curr.isLocked) continue;
          const minStart = (prev.endMinute ?? 0) + Math.max(0, curr.travelTimeFromPrevMin || 0) + 10;
          if ((curr.startMinute ?? 0) < minStart) {
            const dur = Math.max(30, curr.durationMinutes || 60);
            curr.startMinute = minStart;
            curr.endMinute = minStart + dur;
            curr.startTime = formatMinutesToTime(curr.startMinute);
            curr.endTime = formatMinutesToTime(curr.endMinute);
            curr.timeSlot = resolveTimeSlotFromMinute(curr.startMinute);
            changed = true;
          }
        }
      } else if (["CLOSED_DAY", "UNGROUNDED_PLACE", "PLACES_TO_AVOID", "INVALID_DURATION",
        "OUTSIDE_OPENING_HOURS", "OUTSIDE_TRAVEL_WINDOW", "TIME_OVERLAP", "INSUFFICIENT_TRAVEL_TIME"].includes(v.code)) {
        let idx = day.activities.findIndex((a) => !a.isLocked && a.title === v.activityTitle);
        if (idx === -1 && v.previousActivityTitle) {
          idx = day.activities.findIndex((a) => !a.isLocked && a.title === v.previousActivityTitle);
        }
        if (idx !== -1) {
          day.activities.splice(idx, 1);
          refreshRoutes(day);
          changed = true;
        }
      } else if (v.code === "DAILY_TRAVEL_LIMIT_EXCEEDED" && day.activities.length > 1) {
        const removableIdx = [...day.activities]
          .reverse()
          .findIndex((a) => !a.isLocked && a.activityType !== "FOOD" && a.activityType !== "ACCOMMODATION" && a.activityType !== "TRANSPORTATION");
        if (removableIdx !== -1) {
          const actualIdx = day.activities.length - 1 - removableIdx;
          day.activities.splice(actualIdx, 1);
          refreshRoutes(day);
          changed = true;
        }
      }
    }

    if (!changed) break;

    budgetSummary = priceTrip();
    report = validateTrip(budgetSummary);
  }

  // Budget auto-trim repair for paid optional attractions when severe budget overrun occurs
  const alternatives = [];
  let trimmedCount = 0;
  const severeOverrun =
    budgetSummary.plannedBudgetMinor > 0 &&
    budgetSummary.shortfallMinor > budgetSummary.plannedBudgetMinor * 0.35;
  if (
    !budgetSummary.isWithinBudget &&
    severeOverrun &&
    budgetSummary.breakdownMinor.activities > 0 &&
    currentDays.length > 0
  ) {
    let safety = 0;
    while (!budgetSummary.isWithinBudget && safety < 6) {
      safety += 1;
      let bestTarget = null;
      for (const day of currentDays) {
        for (let i = 0; i < day.activities.length; i++) {
          const act = day.activities[i];
          if (
            !act.isLocked &&
            act.priority !== "MUST_VISIT" &&
            !["FOOD", "ACCOMMODATION", "TRANSPORTATION"].includes(act.activityType) &&
            Number(act.estimatedCost || 0) > 0
          ) {
            if (!bestTarget || Number(act.estimatedCost) > Number(bestTarget.act.estimatedCost)) {
              bestTarget = { day, idx: i, act };
            }
          }
        }
      }
      if (!bestTarget) break;
      bestTarget.day.activities.splice(bestTarget.idx, 1);
      refreshRoutes(bestTarget.day);
      trimmedCount += 1;
      budgetSummary = priceTrip();
      report = validateTrip(budgetSummary);
    }
    if (trimmedCount > 0) {
      alternatives.push(
        `Automatically trimmed ${trimmedCount} optional paid stop${trimmedCount > 1 ? "s" : ""} to keep your schedule closer to budget.`
      );
    }
  }

  if (!report.valid) {
    alternatives.push("Relax maximum daily travel limit or daily wake/end hours slightly.");
  }
  if (!budgetSummary.isWithinBudget) {
    alternatives.push(
      `Consider increasing your budget by ~${Math.round(budgetSummary.shortfallMinor / 100)} ${budgetSummary.currency} or switching to BUDGET accommodation style.`
    );
  }

  return {
    days: currentDays,
    budgetSummary,
    validation: report,
    alternatives,
  };
}
