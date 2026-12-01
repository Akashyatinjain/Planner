export const DEFAULT_RECOMMENDATION_WEIGHTS = {
  interestMatch: 0.35,
  seasonalSuitability: 0.25,
  budgetCompatibility: 0.25,
  durationMatch: 0.15,
};

const INTEREST_ALIASES = {
  culture: ["cultural experiences", "culture", "heritage and history", "heritage", "art", "craft"],
  heritage: ["heritage and history", "heritage", "history", "forts", "palaces", "architecture"],
  history: ["heritage and history", "history", "heritage"],
  mountains: ["mountains", "hill stations", "himalayas", "trekking", "adventure"],
  hiking: ["mountains", "adventure", "trekking", "hill stations"],
  trekking: ["adventure", "mountains", "hill stations", "hidden gems"],
  beaches: ["beaches", "island destinations", "coast"],
  beach: ["beaches", "island destinations"],
  islands: ["island destinations", "beaches"],
  spiritual: ["spiritual and religious", "spiritual", "temples", "monasteries"],
  wellness: ["spiritual and religious", "hill stations", "wildlife and nature"],
  nature: ["wildlife and nature", "nature", "hill stations", "mountains"],
  wildlife: ["wildlife and nature", "nature"],
  adventure: ["adventure", "mountains", "wildlife and nature"],
  desert: ["desert destinations", "heritage and history"],
  "hidden gems": ["hidden gems", "cultural experiences", "wildlife and nature"],
  budget: ["budget-friendly", "weekend getaways"],
  weekend: ["weekend getaways", "hill stations", "beaches"],
  food: ["cultural experiences", "local food", "heritage and history"],
  "local food": ["cultural experiences", "heritage and history"],
  photography: ["heritage and history", "wildlife and nature", "mountains", "desert destinations"],
  romantic: ["romantic getaways", "hill stations", "beaches", "island destinations"],
};

const MONTH_ALIASES = {
  jan: "january", january: "january",
  feb: "february", february: "february",
  mar: "march", march: "march",
  apr: "april", april: "april",
  may: "may",
  jun: "june", june: "june",
  jul: "july", july: "july",
  aug: "august", august: "august",
  sep: "september", sept: "september", september: "september",
  oct: "october", october: "october",
  nov: "november", november: "november",
  dec: "december", december: "december",
  winter: ["november", "december", "january", "february"],
  summer: ["march", "april", "may", "june"],
  monsoon: ["july", "august", "september"],
  autumn: ["october", "november"],
  spring: ["february", "march", "april"],
};

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some((v) => typeof v !== "number" || Number.isNaN(v))) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeText(value) {
  return String(value || "").trim().toLowerCase();
}

function expandInterestTerms(interest) {
  const norm = normalizeText(interest);
  const aliases = INTEREST_ALIASES[norm] || [];
  return Array.from(new Set([norm, ...aliases]));
}

function matchesDestinationTokens(tokens, targetTerms) {
  return targetTerms.some((term) => tokens.some((t) => t === term || t.includes(term) || term.includes(t)));
}

function computeInterestScore(dest, interests = []) {
  if (!Array.isArray(interests) || interests.length === 0) return { score: 0.5, matched: [] };
  const destTokens = [
    ...(dest.categories || []),
    ...(dest.tags || []),
    ...(Array.isArray(dest.topAttractions) ? dest.topAttractions.map((a) => a?.category || "") : []),
  ].map(normalizeText).filter(Boolean);

  const matched = [];
  for (const rawInterest of interests) {
    const terms = expandInterestTerms(rawInterest);
    if (matchesDestinationTokens(destTokens, terms)) {
      matched.push(rawInterest);
    }
  }
  return {
    score: matched.length / interests.length,
    matched,
  };
}

function expandMonths(monthInput) {
  const norm = normalizeText(monthInput);
  if (!norm) return [];
  const mapped = MONTH_ALIASES[norm];
  if (Array.isArray(mapped)) return mapped;
  if (typeof mapped === "string") return [mapped];
  return [norm];
}

function computeSeasonalScore(dest, monthInput) {
  const targetMonths = expandMonths(monthInput);
  if (targetMonths.length === 0) return { score: 0.5, match: false };
  const bestMonths = (dest.bestMonths || []).map(normalizeText);
  const bestSeasonText = normalizeText(dest.bestSeason);
  const isMatch = targetMonths.some(
    (m) => bestMonths.some((bm) => bm.includes(m) || m.includes(bm)) || bestSeasonText.includes(m)
  );
  return { score: isMatch ? 1 : 0.12, match: isMatch };
}

function computeBudgetScore(dest, dailyBudget) {
  if (!dailyBudget || Number.isNaN(Number(dailyBudget))) return { score: 0.5, match: false };
  const budget = Number(dailyBudget);
  const low = Number(dest.avgDailyCostLow || 1500);
  const mid = Number(dest.avgDailyCostMid || 4000);
  const high = Number(dest.avgDailyCostHigh || 9000);
  if (budget >= mid) return { score: 1, match: true };
  if (budget >= low) return { score: 0.85, match: true };
  if (budget >= low * 0.78) return { score: 0.45, match: false };
  if (high && budget < low * 0.6) return { score: 0.1, match: false };
  return { score: 0.2, match: false };
}

function computeDurationScore(dest, durationDays) {
  const days = Number(durationDays);
  if (!days || Number.isNaN(days)) return { score: 0.5, match: false };
  const rec = Number(dest.recommendedDays || 3);
  const diff = Math.abs(days - rec);
  if (diff <= 1) return { score: 1, match: true };
  if (diff === 2) return { score: 0.68, match: true };
  if (diff === 3) return { score: 0.35, match: false };
  return { score: 0.15, match: false };
}

/**
 * Round-robins destinations across geographic regions so default browsing showcases diverse Indian landscapes
 * rather than clustering a single state.
 */
export function diversifyDestinationsByRegion(destinations = []) {
  const byRegion = new Map();
  const ordered = [...destinations].sort((a, b) => {
    const featDiff = Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));
    if (featDiff !== 0) return featDiff;
    return Number(b.popularityScore || 80) - Number(a.popularityScore || 80);
  });

  for (const dest of ordered) {
    const key = dest.region || dest.state || "India";
    if (!byRegion.has(key)) byRegion.set(key, []);
    byRegion.get(key).push(dest);
  }

  const buckets = Array.from(byRegion.values());
  const mixed = [];
  let cursor = 0;
  let added = true;
  while (added) {
    added = false;
    for (const bucket of buckets) {
      if (cursor < bucket.length) {
        mixed.push(bucket[cursor]);
        added = true;
      }
    }
    cursor++;
  }
  return mixed;
}

/**
 * Scores destinations using transparent weighted signals (35% interest, 25% season, 25% budget, 15% duration)
 * when user preferences are present. Without preferences, preserves diverse non-personalized browsing order.
 */
export function scoreDestinations(destinations = [], context = {}, customWeights = {}) {
  const weights = {
    interestMatch: customWeights.interestMatch ?? DEFAULT_RECOMMENDATION_WEIGHTS.interestMatch,
    seasonalSuitability: customWeights.seasonalSuitability ?? DEFAULT_RECOMMENDATION_WEIGHTS.seasonalSuitability,
    budgetCompatibility: customWeights.budgetCompatibility ?? DEFAULT_RECOMMENDATION_WEIGHTS.budgetCompatibility,
    durationMatch: customWeights.durationMatch ?? DEFAULT_RECOMMENDATION_WEIGHTS.durationMatch,
  };

  const interests = Array.isArray(context.interests) ? context.interests.filter(Boolean) : [];
  const dailyBudget = context.dailyBudget ? Number(context.dailyBudget) : null;
  const month = context.month ? String(context.month).trim() : null;
  const durationDays = context.durationDays || context.days ? Number(context.durationDays || context.days) : null;
  const originLat = typeof context.originLat === "number" ? context.originLat : null;
  const originLng = typeof context.originLng === "number" ? context.originLng : null;
  const travellerType = context.travellerType ? String(context.travellerType).toUpperCase() : null;
  const wishlistCategories = Array.isArray(context.wishlistCategories) ? context.wishlistCategories : [];

  const effectiveInterests = interests.length > 0 ? interests : wishlistCategories;
  const hasExplicitPreferences =
    effectiveInterests.length > 0 ||
    Boolean(dailyBudget) ||
    Boolean(month) ||
    Boolean(durationDays) ||
    Boolean(travellerType);

  if (!hasExplicitPreferences) {
    const diverse = diversifyDestinationsByRegion(destinations);
    return diverse.map((dest) => ({
      ...dest,
      isPersonalized: false,
      recommendationScore: null,
      recommendationReasons: [],
      recommendationExplanation: `Curated regional highlight across ${dest.region || dest.state || "India"}`,
    }));
  }

  return destinations
    .map((dest) => {
      const interestRes = computeInterestScore(dest, effectiveInterests);
      const seasonRes = computeSeasonalScore(dest, month);
      const budgetRes = computeBudgetScore(dest, dailyBudget);
      const durationRes = computeDurationScore(dest, durationDays);

      let totalWeight = 0;
      let weightedSum = 0;

      if (effectiveInterests.length > 0) {
        weightedSum += interestRes.score * weights.interestMatch;
        totalWeight += weights.interestMatch;
      }
      if (month) {
        weightedSum += seasonRes.score * weights.seasonalSuitability;
        totalWeight += weights.seasonalSuitability;
      }
      if (dailyBudget) {
        weightedSum += budgetRes.score * weights.budgetCompatibility;
        totalWeight += weights.budgetCompatibility;
      }
      if (durationDays) {
        weightedSum += durationRes.score * weights.durationMatch;
        totalWeight += weights.durationMatch;
      }

      let rawScore = totalWeight > 0 ? weightedSum / totalWeight : 0.65;

      // Subtle tie-breakers without overpowering explicit weights
      if (travellerType && Array.isArray(dest.travellerTypes)) {
        const supportsTraveller = dest.travellerTypes.includes(travellerType);
        rawScore = supportsTraveller ? Math.min(1, rawScore + 0.05) : Math.max(0.05, rawScore - 0.06);
      }
      if (originLat != null && originLng != null) {
        const distKm = haversineDistanceKm(originLat, originLng, dest.latitude, dest.longitude);
        if (distKm != null && distKm < 650) {
          rawScore = Math.min(1, rawScore + 0.03);
        }
      }

      const reasons = [];
      if (interestRes.matched.length > 0) {
        reasons.push(`Matches your ${interestRes.matched.slice(0, 2).join(" & ")} interests`);
      }
      if (seasonRes.match && month) {
        reasons.push(`Suitable for travelling in ${month}`);
      }
      if (budgetRes.match && dailyBudget) {
        reasons.push(`Within your preferred daily budget`);
      }
      if (durationRes.match && durationDays) {
        reasons.push(`Ideal for a ${durationDays}-day trip`);
      }
      if (reasons.length === 0) {
        reasons.push(`Distinctive destination experience in ${dest.state || "India"}`);
      }

      return {
        ...dest,
        isPersonalized: true,
        recommendationScore: Math.round(Math.max(0.05, Math.min(1, rawScore)) * 100),
        recommendationReasons: reasons,
        recommendationExplanation: `Recommended because: ${reasons.join(" · ")}`,
      };
    })
    .sort((a, b) => {
      const scoreDiff = (b.recommendationScore || 0) - (a.recommendationScore || 0);
      if (scoreDiff !== 0) return scoreDiff;
      return (b.popularityScore || 80) - (a.popularityScore || 80);
    });
}
