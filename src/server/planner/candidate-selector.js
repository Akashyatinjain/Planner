import { haversineDistanceKm } from "@/lib/recommendations";

/**
 * Phases C & D: Deterministic candidate deduplication, interest/dietary/accessibility
 * scoring, and spatial clustering into day-wise geographic buckets.
 */
export function selectAndClusterCandidates({
  candidates = [],
  trip,
  daysCount,
  maxPerDay = 5,
}) {
  const avoidTokens = (trip.placesToAvoid || []).map((x) => x.toLowerCase().trim()).filter(Boolean);
  const mustVisitTokens = (trip.mustVisit || []).map((x) => x.toLowerCase().trim()).filter(Boolean);
  const interests = (trip.interests || []).map((x) => x.toLowerCase().trim());
  const dietary = (trip.dietaryPrefs || []).map((x) => x.toLowerCase().trim());
  const needsAccessible = Boolean(trip.accessibilityNeeds && trip.accessibilityNeeds.trim().length > 2);

  // 1. Deduplicate by externalPlaceId or close proximity (<120m with similar name)
  const deduped = [];
  for (const cand of candidates) {
    const nameLower = String(cand.name || "").toLowerCase();
    if (!nameLower) continue;

    // Filter user-excluded places
    if (avoidTokens.some((tok) => nameLower.includes(tok))) continue;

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
  const scored = deduped.map((cand) => {
    const haystack = `${cand.name} ${cand.category || ""} ${(cand.categories || []).join(" ")}`.toLowerCase();
    let score = 0;

    const isMustVisit = mustVisitTokens.some((tok) => haystack.includes(tok));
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
    if (needsAccessible && cand.accessibilitySummary) score += 25;

    return {
      ...cand,
      isMustVisit,
      selectionScore: score,
    };
  });

  scored.sort((a, b) => b.selectionScore - a.selectionScore);

  const desiredTotal = Math.max(daysCount * 2, Math.min(scored.length, daysCount * maxPerDay));
  const selected = scored.slice(0, desiredTotal);

  // Track any user must-visit requests that matched zero verified candidates
  const unmatchedMustVisits = (trip.mustVisit || []).filter((req) => {
    const tok = req.toLowerCase().trim();
    return !selected.some((c) => c.name.toLowerCase().includes(tok));
  });

  // 3. Spatial clustering into `daysCount` balanced geographic buckets
  const buckets = Array.from({ length: daysCount }, (_, i) => ({
    dayNumber: i + 1,
    places: [],
  }));

  if (selected.length === 0) {
    return { selected, buckets, unmatchedMustVisits };
  }

  // Sort geocoded selected items by polar angle / latitude around destination centroid
  const centerLat =
    trip.destinationLat ??
    selected.find((s) => s.latitude != null)?.latitude ??
    0;
  const centerLng =
    trip.destinationLng ??
    selected.find((s) => s.longitude != null)?.longitude ??
    0;

  const sortedSpatial = [...selected].sort((a, b) => {
    if (a.latitude == null || b.latitude == null) return 0;
    const angleA = Math.atan2(a.latitude - centerLat, a.longitude - centerLng);
    const angleB = Math.atan2(b.latitude - centerLat, b.longitude - centerLng);
    return angleA - angleB;
  });

  // Distribute contiguous spatial slices evenly across days (keeps nearby stops together!)
  const chunkSize = Math.ceil(sortedSpatial.length / daysCount);
  for (let i = 0; i < sortedSpatial.length; i++) {
    const dayIdx = Math.min(daysCount - 1, Math.floor(i / Math.max(1, chunkSize)));
    buckets[dayIdx].places.push(sortedSpatial[i]);
  }

  return {
    selected,
    buckets,
    unmatchedMustVisits,
  };
}
