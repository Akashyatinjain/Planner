import { formatMinutesToTime, resolveTimeSlotFromMinute } from "./time-scheduler";
import { calculateDeterministicTripBudget } from "./budget-calculator";
import { validateGeneratedItinerary } from "./itinerary-validator";

/**
 * Bounded deterministic repair loop (max 3 passes).
 * Fixes overlapping slots, closed days (moves/drops optional item), and daily travel caps
 * without touching locked or confirmed items. If unresolvable, emits clear diagnostics.
 */
export function validateAndRepairItinerary({
  trip,
  days,
  candidates,
  stays,
  transport,
  unchangedDays = [],
}) {
  const currentDays = days.map((day) => ({ ...day, activities: day.activities.map((activity) => ({ ...activity })) }));
  const priceTrip = () => calculateDeterministicTripBudget({ trip, days: [...currentDays, ...unchangedDays], stays, transport });
  const validateTrip = (budgetSummary) => validateGeneratedItinerary({
    trip, days: currentDays, candidates, budgetSummary, unchangedDays,
  });
  let budgetSummary = priceTrip();
  let report = validateTrip(budgetSummary);

  for (let pass = 0; pass < 3 && !report.valid; pass++) {
    let changed = false;

    for (const v of report.violations) {
      const day = currentDays.find((d) => d.dayNumber === v.dayNumber);
      if (!day) continue;

      if (v.code === "TIME_OVERLAP" || v.code === "INSUFFICIENT_TRAVEL_TIME") {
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
      } else if (v.code === "CLOSED_DAY" || v.code === "UNGROUNDED_PLACE") {
        const idx = day.activities.findIndex(
          (a) => !a.isLocked && a.title === v.activityTitle
        );
        if (idx !== -1) {
          day.activities.splice(idx, 1);
          changed = true;
        }
      } else if (v.code === "DAILY_TRAVEL_LIMIT_EXCEEDED" && day.activities.length > 1) {
        // Trim last unlocked non-meal stop with longest transit leg
        const removableIdx = [...day.activities]
          .reverse()
          .findIndex((a) => !a.isLocked && a.activityType !== "FOOD" && a.activityType !== "ACCOMMODATION");
        if (removableIdx !== -1) {
          const actualIdx = day.activities.length - 1 - removableIdx;
          day.activities.splice(actualIdx, 1);
          changed = true;
        }
      }
    }

    if (!changed) break;

    budgetSummary = priceTrip();
    report = validateTrip(budgetSummary);
  }

  const alternatives = [];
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
