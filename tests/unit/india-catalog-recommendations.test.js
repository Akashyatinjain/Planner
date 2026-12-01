import { describe, it, expect } from "vitest";
import {
  INDIAN_DESTINATIONS_100,
  EXPLORE_CATEGORIES,
  INDIA_REGIONS,
} from "../../prisma/data/indian-destinations";
import { VERIFIED_MEDIA } from "../../prisma/data/verified-media";
import {
  DEFAULT_RECOMMENDATION_WEIGHTS,
  diversifyDestinationsByRegion,
  scoreDestinations,
} from "@/lib/recommendations";

describe("India-100 Travel Discovery Catalog & Weighted Recommendations", () => {
  it("contains exactly 100 unique destinations spanning every Indian region & valid coordinates", () => {
    expect(INDIAN_DESTINATIONS_100).toHaveLength(100);
    const slugs = new Set(INDIAN_DESTINATIONS_100.map((d) => d.slug));
    const covers = new Set(INDIAN_DESTINATIONS_100.map((d) => d.coverImage));
    expect(slugs.size).toBe(100);
    expect(covers.size).toBe(100);
    expect(Object.keys(VERIFIED_MEDIA)).toHaveLength(100);

    for (const region of INDIA_REGIONS) {
      expect(INDIAN_DESTINATIONS_100.some((d) => d.region === region)).toBe(true);
    }
    for (const cat of EXPLORE_CATEGORIES) {
      expect(
        INDIAN_DESTINATIONS_100.some(
          (d) =>
            d.categories.includes(cat) ||
            (cat === "Hidden Gems" && d.isHiddenGem)
        )
      ).toBe(true);
    }

    for (const dest of INDIAN_DESTINATIONS_100) {
      expect(dest.catalogTier).toBe("INDIA_100");
      expect(dest.isIndian).toBe(true);
      expect(Number.isFinite(dest.latitude)).toBe(true);
      expect(Number.isFinite(dest.longitude)).toBe(true);
      expect(dest.suggestedItinerary.length).toBeGreaterThanOrEqual(2);
      expect(dest.nearestAirport || dest.nearestRailway).toBeTruthy();
    }
  });

  it("enforces exact 35/25/25/15 recommendation weights and produces explicit factor explanations", () => {
    expect(DEFAULT_RECOMMENDATION_WEIGHTS).toEqual({
      interestMatch: 0.35,
      seasonalSuitability: 0.25,
      budgetCompatibility: 0.25,
      durationMatch: 0.15,
    });

    const ranked = scoreDestinations(INDIAN_DESTINATIONS_100, {
      interests: ["Adventure", "Mountains"],
      month: "July",
      dailyBudget: 3500,
      durationDays: 7,
    });

    expect(ranked[0].isPersonalized).toBe(true);
    expect(ranked[0].recommendationScore).toBeGreaterThanOrEqual(85);
    expect(ranked[0].recommendationExplanation).toMatch(/Matches your/i);
    expect(ranked[0].recommendationExplanation).toMatch(/Suitable for travelling in July/i);
    expect(ranked[0].recommendationExplanation).toMatch(/Within your preferred daily budget/i);
    expect(ranked[0].recommendationExplanation).toMatch(/Ideal for a 7-day trip/i);
  });

  it("returns diverse multi-region destinations without fabricated scores when user has no preferences", () => {
    const scored = scoreDestinations(INDIAN_DESTINATIONS_100, {});
    expect(scored).toHaveLength(100);
    expect(scored[0].isPersonalized).toBe(false);
    expect(scored[0].recommendationScore).toBeNull();
    const topSevenRegions = new Set(scored.slice(0, 7).map((d) => d.region));
    expect(topSevenRegions.size).toBeGreaterThanOrEqual(5);

    const diverse = diversifyDestinationsByRegion(INDIAN_DESTINATIONS_100);
    expect(diverse).toHaveLength(100);
  });
});
