import { describe, it, expect } from "vitest";
import { scoreDestinations, haversineDistanceKm } from "@/lib/recommendations";

describe("weighted destination recommendation engine", () => {
  const sample = [
    {
      id: "d1",
      name: "Manali",
      latitude: 32.2432,
      longitude: 77.1892,
      avgDailyCostLow: 1800,
      avgDailyCostMid: 4200,
      bestMonths: ["October", "November"],
      categories: ["Mountains", "Adventure"],
      tags: ["Budget-friendly"],
      popularityScore: 95,
    },
    {
      id: "d2",
      name: "Interlaken",
      latitude: 46.6863,
      longitude: 7.8632,
      avgDailyCostLow: 11500,
      avgDailyCostMid: 21000,
      bestMonths: ["July"],
      categories: ["Mountains"],
      tags: ["Luxury"],
      popularityScore: 90,
    },
  ];

  it("computes haversine distance accurately", () => {
    const dist = haversineDistanceKm(28.6139, 77.209, 26.9124, 75.7873);
    expect(dist).toBeGreaterThan(220);
    expect(dist).toBeLessThan(280);
  });

  it("ranks destinations higher when interests, budget, and month align", () => {
    const ranked = scoreDestinations(sample, {
      interests: ["Mountains", "Adventure"],
      dailyBudget: 4500,
      month: "October",
      originLat: 28.6139,
      originLng: 77.209,
    });
    expect(ranked[0].name).toBe("Manali");
    expect(ranked[0].recommendationExplanation).toContain("Recommended because");
  });
});
