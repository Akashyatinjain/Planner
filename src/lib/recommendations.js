/**
 * Weighted destination recommendation engine with configurable weights and
 * human-readable explanation generation.
 */

export const DEFAULT_RECOMMENDATION_WEIGHTS = {
  interestMatch: 0.35,
  budgetCompatibility: 0.25,
  seasonalSuitability: 0.15,
  proximity: 0.1,
  popularity: 0.1,
  wishlistAffinity: 0.05,
};

/**
 * Haversine great-circle distance in kilometers.
 */
export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  if (
    lat1 === null ||
    lat1 === undefined ||
    lng1 === null ||
    lng1 === undefined ||
    lat2 === null ||
    lat2 === undefined ||
    lng2 === null ||
    lng2 === undefined
  ) {
    return null;
  }

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Score and rank destinations based on user preferences, budget, month, and proximity.
 */
export function scoreDestinations(destinations, context = {}, weights = DEFAULT_RECOMMENDATION_WEIGHTS) {
  const userInterests = (context.interests || []).map((i) => i.toLowerCase());
  const dailyBudget = context.dailyBudget ? Number(context.dailyBudget) : null;
  const targetMonth = context.month
    ? context.month
    : new Date().toLocaleString("en-US", { month: "long" });
  const originLat = context.originLat ?? null;
  const originLng = context.originLng ?? null;
  const savedIds = new Set(context.wishlistDestinationIds || []);

  return destinations
    .map((dest) => {
      const destCategories = (dest.categories || []).map((c) => c.toLowerCase());
      const destTags = (dest.tags || []).map((t) => t.toLowerCase());
      const combinedAttrs = [...destCategories, ...destTags];

      // 1. Interest match (0..1)
      let interestScore = 0.5;
      const matchedInterests = [];
      if (userInterests.length > 0) {
        for (const interest of userInterests) {
          if (combinedAttrs.some((a) => a.includes(interest) || interest.includes(a))) {
            matchedInterests.push(interest);
          }
        }
        interestScore = Math.min(1, matchedInterests.length / Math.min(userInterests.length, 3));
      }

      // 2. Budget compatibility (0..1)
      let budgetScore = 0.7;
      let isBudgetFriendly = false;
      const midCost = Number(dest.avgDailyCostMid || 5000);
      const lowCost = Number(dest.avgDailyCostLow || 2500);
      if (dailyBudget && dailyBudget > 0) {
        if (dailyBudget >= midCost) {
          budgetScore = 1;
          isBudgetFriendly = true;
        } else if (dailyBudget >= lowCost) {
          budgetScore = 0.75;
          isBudgetFriendly = true;
        } else {
          budgetScore = Math.max(0.1, dailyBudget / lowCost);
        }
      } else if (lowCost <= 2500) {
        isBudgetFriendly = true;
      }

      // 3. Seasonal suitability (0..1)
      const bestMonths = (dest.bestMonths || []).map((m) => m.toLowerCase());
      const isSeasonMatch =
        bestMonths.length === 0 || bestMonths.includes(targetMonth.toLowerCase());
      const seasonalScore = isSeasonMatch ? 1 : 0.35;

      // 4. Proximity (0..1)
      const distanceKm = haversineDistanceKm(originLat, originLng, dest.latitude, dest.longitude);
      let proximityScore = 0.6;
      if (distanceKm !== null) {
        // Closer destinations score higher for quick getaways, normalized on 0..5000km scale
        proximityScore = Math.max(0.1, 1 - Math.min(distanceKm, 5000) / 5000);
      }

      // 5. Popularity (0..1)
      const popularityScore = Math.min(1, Math.max(0, (dest.popularityScore || 75) / 100));

      // 6. Wishlist affinity (0..1)
      const wishlistScore = savedIds.has(dest.id) ? 1 : 0.4;

      const totalScore =
        interestScore * weights.interestMatch +
        budgetScore * weights.budgetCompatibility +
        seasonalScore * weights.seasonalSuitability +
        proximityScore * weights.proximity +
        popularityScore * weights.popularity +
        wishlistScore * weights.wishlistAffinity;

      const reasons = [];
      if (matchedInterests.length > 0) {
        reasons.push(matchedInterests.slice(0, 2).join(" and "));
      }
      if (isBudgetFriendly) {
        reasons.push("budget-friendly travel");
      }
      if (isSeasonMatch && dest.bestMonths?.length > 0) {
        reasons.push(`great conditions in ${targetMonth}`);
      }

      const explanation =
        reasons.length > 0
          ? `Recommended because it matches ${reasons.join(", ")}.`
          : `Recommended for its ${dest.categories?.slice(0, 2).join(" & ") || "curated"} highlights.`;

      return {
        ...dest,
        distanceKm,
        recommendationScore: Math.round(totalScore * 100),
        recommendationExplanation: explanation,
      };
    })
    .sort((a, b) => b.recommendationScore - a.recommendationScore);
}
