import { evaluateOpeningHoursForDate, parseTimeToMinutes } from "./time-scheduler";
import { matchesPlaceName } from "./candidate-selector";

/**
 * Phase I: Hard Constraint Validator verifying place grounding, dates, overlaps,
 * travel feasibility, opening hours, max daily transit, locked pins, must-visits, and budget.
 */
export function validateGeneratedItinerary({
  trip,
  days = [],
  candidates = [],
  budgetSummary,
  unchangedDays = [],
}) {
  const violations = [];
  const warnings = [];
  const candidateIds = new Set(candidates.map((c) => c.candidateId).filter(Boolean));
  const candidateNames = new Set(candidates.map((c) => c.name.toLowerCase()));

  let validatedPlacesCount = 0;
  let totalScheduledAttractions = 0;

  for (const day of days) {
    const acts = [...(day.activities || [])].sort(
      (a, b) => (a.startMinute ?? parseTimeToMinutes(a.startTime) ?? 0) - (b.startMinute ?? parseTimeToMinutes(b.startTime) ?? 0)
    );

    let dailyTransitMin = 0;

    for (let i = 0; i < acts.length; i++) {
      const act = acts[i];
      const startMin = act.startMinute ?? parseTimeToMinutes(act.startTime);
      const endMin = act.endMinute ?? parseTimeToMinutes(act.endTime);

      if (!act.isLocked && (act.candidateId || (candidates.length > 0 && act.placeReferenceId))) {
        totalScheduledAttractions += 1;
        if (
          (act.candidateId && candidateIds.has(act.candidateId)) ||
          candidateNames.has(String(act.title || "").toLowerCase())
        ) {
          validatedPlacesCount += 1;
        } else {
          violations.push({
            code: "UNGROUNDED_PLACE",
            severity: "HARD",
            dayNumber: day.dayNumber,
            activityTitle: act.title,
            message: `Day ${day.dayNumber}: "${act.title}" is not present in verified candidates.`,
          });
        }
      }

      if (startMin != null && endMin != null && endMin <= startMin) {
        violations.push({
          code: "INVALID_DURATION",
          severity: "HARD",
          dayNumber: day.dayNumber,
          activityTitle: act.title,
          message: `Day ${day.dayNumber}: "${act.title}" ends before or when it starts.`,
        });
      }

      dailyTransitMin += Math.max(0, Number(act.travelTimeFromPrevMin || 0));

      if (i > 0) {
        const prev = acts[i - 1];
        const prevEnd = prev.endMinute ?? parseTimeToMinutes(prev.endTime);
        const gapMin = Math.max(0, Number(act.travelTimeFromPrevMin || 0));
        if (prevEnd != null && startMin != null && startMin < prevEnd) {
          violations.push({
            code: "TIME_OVERLAP",
            severity: "HARD",
            dayNumber: day.dayNumber,
            activityTitle: act.title,
            message: `Day ${day.dayNumber}: "${act.title}" (${act.startTime}) overlaps "${prev.title}" (ends ${prev.endTime}).`,
          });
        } else if (prevEnd != null && startMin != null && startMin - prevEnd < gapMin) {
          violations.push({
            code: "INSUFFICIENT_TRAVEL_TIME",
            severity: "HARD",
            dayNumber: day.dayNumber,
            activityTitle: act.title,
            message: `Day ${day.dayNumber}: Travel leg to "${act.title}" requires ${gapMin} min but gap is ${startMin - prevEnd} min.`,
          });
        }
      }

      const avoidTokens = (trip.placesToAvoid || []).map((t) => String(t).toLowerCase().trim()).filter(Boolean);
      if (avoidTokens.some((tok) => matchesPlaceName(act, tok))) {
        violations.push({
          code: "PLACES_TO_AVOID",
          severity: "HARD",
          dayNumber: day.dayNumber,
          activityTitle: act.title,
          message: `Day ${day.dayNumber}: "${act.title}" matches a place you asked to avoid.`,
        });
      }

      const ohCheck = evaluateOpeningHoursForDate({
        openingHoursText: act.openingHours,
        localDate: day.localDate || String(day.date).slice(0, 10),
      });
      if (!ohCheck.isOpenDay) {
        violations.push({
          code: "CLOSED_DAY",
          severity: "HARD",
          dayNumber: day.dayNumber,
          activityTitle: act.title,
          message: `Day ${day.dayNumber}: "${act.title}" is scheduled on a closed day (${ohCheck.warning}).`,
        });
      } else if (
        ohCheck.status === "VERIFIED" &&
        ohCheck.openMinute != null &&
        ohCheck.closeMinute != null &&
        startMin != null &&
        endMin != null &&
        !["FOOD", "ACCOMMODATION", "TRANSPORTATION", "RELAXATION"].includes(act.activityType) &&
        (startMin + 10 < ohCheck.openMinute || endMin - 10 > ohCheck.closeMinute)
      ) {
        warnings.push(
          `Day ${day.dayNumber} (${act.title}): Visit extends outside standard posted opening hours (${act.openingHours}).`
        );
      } else if (ohCheck.status === "UNVERIFIED" && act.activityType !== "FOOD" && act.activityType !== "ACCOMMODATION") {
        if (act.candidateId || act.placeId || act.placeReferenceId || act.latitude != null) {
          warnings.push(`Day ${day.dayNumber} (${act.title}): Verify opening hours directly before visiting.`);
        }
      }
    }

    if (
      trip.maxDailyTravelMinutes &&
      dailyTransitMin > trip.maxDailyTravelMinutes
    ) {
      violations.push({
        code: "DAILY_TRAVEL_LIMIT_EXCEEDED",
        severity: "HARD",
        dayNumber: day.dayNumber,
        message: `Day ${day.dayNumber} transit (${dailyTransitMin} min) exceeds your ${trip.maxDailyTravelMinutes} min limit.`,
      });
    }
  }

  // Must-visit coverage check
  const allStops = [...days, ...unchangedDays].flatMap((d) => d.activities || []);
  const placesById = new Map(candidates.map((place) => [place.candidateId, place]));
  for (const mv of trip.mustVisit || []) {
    if (mv.trim() && !allStops.some((act) => matchesPlaceName(placesById.get(act.candidateId) || act, mv))) {
      warnings.push(`Must-visit location "${mv}" could not be matched cleanly in verified data.`);
    }
  }

  // Budget check
  if (budgetSummary && !budgetSummary.isWithinBudget) {
    warnings.push(
      `Estimated cost exceeds planned budget by ${Math.round(budgetSummary.shortfallMinor / 100)} ${budgetSummary.currency}.`
    );
  }

  const validPlaceRate =
    totalScheduledAttractions > 0 ? validatedPlacesCount / totalScheduledAttractions : 1;

  return {
    valid: violations.length === 0,
    violations,
    warnings: Array.from(new Set(warnings)),
    metrics: {
      validPlaceRate: Math.round(validPlaceRate * 1000) / 1000,
      hardViolationCount: violations.length,
      warningCount: warnings.length,
    },
  };
}
