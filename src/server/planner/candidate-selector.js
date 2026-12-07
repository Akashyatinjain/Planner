import { evaluateOpeningHoursForDate, resolveDayLocalDate } from "./time-scheduler";
import { haversineDistanceKm } from "@/lib/recommendations";

export function matchesPlaceName(candidate, phrase) {
  const normalized = String(phrase || "")
    .trim()
    .toLowerCase();
  return (
    Boolean(normalized) &&
    [candidate.name || candidate.title, ...(candidate.aliases || [])].some((name) =>
      String(name || "")
        .toLowerCase()
        .includes(normalized)
    )
  );
}

/**
 * Phases C & D: Deterministic candidate deduplication, interest/dietary/accessibility
 * scoring, and spatial clustering into day-wise geographic buckets.
 */
export function selectAndClusterCandidates({
  candidates = [],
  trip,
  daysCount,
  maxPerDay = 5,
  excludedActivities = [],
  targetDayNumber = null,
  lockedStopCounts = new Map(),
  dayPlans = [],
  windows,
}) {
  const avoidTokens = (trip.placesToAvoid || []).map((x) => x.toLowerCase().trim()).filter(Boolean);
  const mustVisitTokens = (trip.mustVisit || []).map((x) => x.toLowerCase().trim()).filter(Boolean);
  const interests = (trip.interests || []).map((x) => x.toLowerCase().trim());
  const dietary = (trip.dietaryPrefs || []).map((x) => x.toLowerCase().trim());
  const accessibilityLower = String(trip.accessibilityNeeds || "").toLowerCase();
  const needsStepFree = /wheelchair|step-free|senior|knee|elder|mobility/i.test(accessibilityLower);
  const dayPlanByNum = new Map((dayPlans || []).map((d) => [d.dayNumber, d]));

  // 1. Deduplicate by externalPlaceId or close proximity (<120m with similar name)
  const deduped = [];
  for (const cand of candidates) {
    const nameLower = String(cand.name || "").toLowerCase();
    if (!nameLower) continue;

    // Filter user-excluded places
    if (avoidTokens.some((tok) => matchesPlaceName(cand, tok))) continue;
    if (
      excludedActivities.some(
        (act) =>
          (cand.externalPlaceId && cand.externalPlaceId === act.placeId) ||
          [nameLower, ...(cand.aliases || []).map((alias) => alias.toLowerCase())].includes(
            String(act.title || "").toLowerCase()
          )
      )
    )
      continue;

    // Filter non-veg / bar spots if strict Jain or Vegetarian requested
    const isFoodSpot = /restaurant|cafe|food|bar|pub|dining/i.test(
      [cand.category, ...(cand.categories || [])].join(" ")
    );
    if (isFoodSpot && dietary.some((d) => d.includes("jain") || d.includes("vegetarian"))) {
      if (/steakhouse|seafood|nightclub|brewery|barbeque/i.test(nameLower)) continue;
    }

    const dup = deduped.find((existing) => {
      if (cand.externalPlaceId && existing.externalPlaceId === cand.externalPlaceId) return true;
      if (
        cand.latitude != null &&
        cand.longitude != null &&
        existing.latitude != null &&
        existing.longitude != null
      ) {
        const km = haversineDistanceKm(
          cand.latitude,
          cand.longitude,
          existing.latitude,
          existing.longitude
        );
        if (km !== null && km < 0.12 && existing.name.toLowerCase() === nameLower) return true;
      }
      return existing.name.toLowerCase() === nameLower;
    });

    if (!dup) deduped.push(cand);
  }

  // 2. Score each candidate deterministically
  const scored = deduped.map((cand, originalOrder) => {
    const haystack =
      `${cand.name} ${cand.category || ""} ${(cand.categories || []).join(" ")}`.toLowerCase();
    let score = 0;

    const isMustVisit = mustVisitTokens.some((tok) => matchesPlaceName(cand, tok));
    if (isMustVisit) score += 1000;

    for (const interest of interests) {
      const words = interest.split(/\s+/).filter((w) => w.length > 2);
      if (words.some((w) => haystack.includes(w))) {
        score += 30;
      }
    }

    if (cand.verificationStatus === "VERIFIED") score += 20;
    if (cand.openingHoursText || cand.openingHoursJson) score += 10;
    if (typeof cand.rating === "number") score += cand.rating * 5;
    if (needsStepFree) {
      if (cand.accessibilitySummary) score += 30;
      if (/trek|hike|steep|climb|ropeway|zip/i.test(haystack) && !isMustVisit) {
        score -= 45;
      }
    }
    if (cand.district) score += 70;

    return {
      ...cand,
      isMustVisit,
      priority: isMustVisit ? "MUST_VISIT" : score >= 55 ? "RECOMMENDED" : "OPTIONAL",
      selectionScore: score,
      originalOrder,
    };
  });

  scored.sort((a, b) => b.selectionScore - a.selectionScore);

  const buckets = Array.from({ length: daysCount }, (_, i) => ({
    dayNumber: i + 1,
    places: [],
  })).filter((bucket) => !targetDayNumber || bucket.dayNumber === targetDayNumber);
  const dates = new Map(buckets.map(({ dayNumber }) => [dayNumber,
    windows ? resolveDayLocalDate(trip.localStartDate || trip.startDate, dayNumber) : null,
  ]));
  const capacity = (bucket) => {
    const window = windows?.get(bucket.dayNumber);
    const timeCapacity = window ? Math.max(0, Math.ceil((window.endMinute - window.startMinute) / 90)) : maxPerDay;
    return Math.max(0, Math.min(maxPerDay, timeCapacity) - (lockedStopCounts.get(bucket.dayNumber) || 0));
  };
  function fitsDay(stop, bucket) {
    const city = dayPlanByNum.get(bucket.dayNumber)?.cityName;
    if (city && stop.cityName && city.toLowerCase() !== stop.cityName.toLowerCase()) return false;
    const window = windows?.get(bucket.dayNumber);
    if (!window) return true;
    const hours = evaluateOpeningHoursForDate({
      localDate: dates.get(bucket.dayNumber),
      openingHoursText: stop.openingHoursText,
      weeklyClosedDays: stop.weeklyClosedDays,
    });
    const duration = Math.min(180, Math.max(30, stop.estimatedDurationMin || 75)) + Math.max(0, stop.queueTimeMin || 0);
    return hours.isOpenDay && (hours.windows || [[0, 1440]]).some(([open, close]) =>
      Math.min(close, window.endMinute, stop.visitWindowEnd ?? 1440) -
      Math.max(open, window.startMinute, stop.visitWindowStart ?? 0) >= duration
    );
  }

  const assigned = new Set();
  for (const bucket of buckets) {
    const guideStops = scored
      .filter((stop) => stop.district === bucket.dayNumber && fitsDay(stop, bucket))
      .sort(
        (a, b) => Number(b.isMustVisit) - Number(a.isMustVisit) || a.originalOrder - b.originalOrder
      );
    const guideSelection = guideStops.slice(0, capacity(bucket));
    bucket.places.push(...guideSelection);
    if (guideSelection.length) {
      bucket.title = guideSelection[0].dayTitle;
      bucket.description = guideSelection[0].dayDescription;
    }
    for (const stop of guideSelection) assigned.add(stop);
  }

  const nearby = (a, b) =>
    haversineDistanceKm(a?.latitude, a?.longitude, b?.latitude, b?.longitude) ?? Infinity;
  for (const stop of scored.filter(
    (candidate) => candidate.isMustVisit && !assigned.has(candidate)
  )) {
    const bucket = [...buckets]
      .sort(
        (a, b) =>
          nearby(stop, a.places[0]) - nearby(stop, b.places[0]) || a.places.length - b.places.length
      )
      .find(
        (day) =>
          fitsDay(stop, day) && (day.places.length < capacity(day) ||
          day.places.some((candidate) => !candidate.isMustVisit))
      );
    if (!bucket) break;
    if (bucket.places.length >= capacity(bucket)) {
      const idx = bucket.places.findLastIndex((candidate) => !candidate.isMustVisit);
      assigned.delete(bucket.places[idx]);
      bucket.places.splice(idx, 1);
    }
    bucket.places.push(stop);
    assigned.add(stop);
  }

  const lastGuideDay = Math.max(0, ...scored.map((stop) => stop.district || 0));
  const pool = scored.filter(
    (stop) =>
      !assigned.has(stop) &&
      (!stop.district ||
        stop.district > daysCount ||
        daysCount > lastGuideDay ||
        (targetDayNumber && stop.district !== targetDayNumber) ||
        (windows && !buckets.some((bucket) => bucket.dayNumber === stop.district && fitsDay(stop, bucket))))
  );
  const total = Math.min(
    buckets.reduce((sum, bucket) => sum + capacity(bucket), 0),
    assigned.size + pool.length
  );
  const activeBuckets = buckets.filter((bucket) => capacity(bucket) > 0);
  const baseCount = Math.floor(total / Math.max(1, activeBuckets.length));
  const extraDays = total % Math.max(1, activeBuckets.length);
  for (const [index, bucket] of activeBuckets.entries()) {
    const plan = dayPlanByNum.get(bucket.dayNumber);
    if (plan?.cityName && !bucket.title) {
      bucket.cityName = plan.cityName;
    }
    const targetCount = Math.min(capacity(bucket), windows && total >= activeBuckets.length ? Math.max(1, baseCount + (index < extraDays ? 1 : 0)) : baseCount + (index < extraDays ? 1 : 0));
    while (bucket.places.length < targetCount && pool.length) {
      const anchor = bucket.places[0] || (plan?.latitude != null ? plan : null);
      if (anchor) {
        pool.sort((a, b) => {
          const cityBonusA = plan?.cityName && a.cityName && a.cityName.toLowerCase() === plan.cityName.toLowerCase() ? -500 : 0;
          const cityBonusB = plan?.cityName && b.cityName && b.cityName.toLowerCase() === plan.cityName.toLowerCase() ? -500 : 0;
          return cityBonusA - cityBonusB || nearby(a, anchor) - nearby(b, anchor) || b.selectionScore - a.selectionScore;
        });
      }
      const picked = pool.findIndex((stop) => fitsDay(stop, bucket));
      if (picked === -1) break;
      bucket.places.push(...pool.splice(picked, 1));
    }
    bucket.places.sort((a, b) => (a.visitWindowStart ?? 13 * 60) - (b.visitWindowStart ?? 13 * 60));
  }

  // Attach up to 2 backup alternatives per selected stop (prioritizing indoor alternatives too)
  const unselected = scored.filter((cand) => !assigned.has(cand));
  for (const bucket of buckets) {
    bucket.places = bucket.places.map((stop) => {
      const backups = unselected
        .filter((u) => u.candidateId !== stop.candidateId && fitsDay(u, bucket) && (u.isIndoor || u.activityType === stop.activityType))
        .slice(0, 2)
        .map((u) => ({
          title: u.name,
          reason: u.isIndoor ? "Indoor weather / crowd backup" : "Alternative nearby experience",
          estimatedCost: u.estimatedCost || 0,
          estimatedDurationMin: u.estimatedDurationMin || 60,
          isIndoor: Boolean(u.isIndoor),
          locationName: u.address || u.cityName || "",
        }));
      return { ...stop, alternatives: backups };
    });
  }

  const selected = buckets.flatMap((bucket) => bucket.places);
  const unmatchedMustVisits = (trip.mustVisit || []).filter(
    (req) =>
      !selected.some((candidate) => matchesPlaceName(candidate, req)) &&
      !excludedActivities.some((activity) => matchesPlaceName(activity, req))
  );
  return {
    selected,
    buckets,
    unmatchedMustVisits,
  };
}
