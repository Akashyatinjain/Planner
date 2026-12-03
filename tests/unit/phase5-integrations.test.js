import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    destination: { findFirst: vi.fn(async () => null) },
    placeReference: { upsert: vi.fn(), findUnique: vi.fn() },
    apiUsageLog: { create: vi.fn() },
  },
}));
vi.mock("@/lib/redis", () => ({
  redis: null,
  cacheGet: vi.fn(async () => null),
  cacheSet: vi.fn(async () => true),
}));

import { weatherIntegrationService } from "@/server/integrations/weather/weather.service";
import { routesIntegrationService } from "@/server/integrations/maps/routes.service";
import { hotelsIntegrationService } from "@/server/integrations/hotels/hotels.service";
import { transportIntegrationService } from "@/server/integrations/transport/transport.service";
import { withCircuitBreaker } from "@/server/integrations/resilience";

describe("Phase 5 External Integrations & Transparency", () => {
  it("flags dates beyond the 5-day forecast horizon as OUT_OF_HORIZON without fabricating weather", async () => {
    const futureStart = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
    const res = await weatherIntegrationService.getWeather({
      latitude: 32.24,
      longitude: 77.18,
      startDate: futureStart,
    });
    expect(res.available).toBe(false);
    expect(res.verificationStatus).toBe("UNAVAILABLE");
    expect(res.forecastStatus).toBe("OUT_OF_HORIZON");
    expect(res.daily).toEqual([]);
  });

  it("explicitly labels Haversine matrix fallback as ESTIMATED & approximate (never live road distance)", async () => {
    const res = await routesIntegrationService.computeMatrix(
      [
        { latitude: 32.2432, longitude: 77.1892 },
        { latitude: 32.315, longitude: 77.155 },
      ],
      "DRIVING"
    );
    expect(res.verificationStatus).toBe("ESTIMATED");
    expect(res.isApproximate).toBe(true);
    expect(res.method).toBe("haversine-approximate");
    expect(res.distancesKm[0][1]).toBeGreaterThan(0);
  });

  it("uses an estimated matrix when the provider has missing legs", async () => {
    vi.stubEnv("ROUTES_PROVIDER", "openrouteservice");
    vi.stubEnv("OPENROUTESERVICE_API_KEY", "fixture-key");
    const fetchMock = vi.fn(async () => Response.json({
      distances: [[0, null], [2, 0]],
      durations: [[0, null], [300, 0]],
    }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const points = [
        { latitude: 26.91, longitude: 75.78 },
        { latitude: 26.90, longitude: 75.80 },
      ];
      const matrix = await routesIntegrationService.computeMatrix(points, "DRIVING");
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(matrix.verificationStatus).toBe("ESTIMATED");
      expect(matrix.distancesKm[0][1]).toBeGreaterThan(0);

      await routesIntegrationService.computeMatrix(points, "TRANSIT");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });

  it("provides India rail/bus/auto planning estimates, monsoon/permit advisories, and honest disclaimers", async () => {
    const [stays, transit] = await Promise.all([
      hotelsIntegrationService.searchStays({
        destination: "Manali",
        checkIn: "2026-07-10",
        checkOut: "2026-07-14",
        adults: 3,
      }),
      transportIntegrationService.searchTransport({
        origin: "Delhi",
        destination: "Manali",
        startDate: "2026-07-15",
        currency: "INR",
      }),
    ]);

    expect(stays.isLiveAvailability).toBe(false);
    expect(stays.roomsRequired).toBe(2);
    expect(stays.nights).toBe(4);
    expect(stays.disclaimer).toMatch(/estimate/i);

    expect(transit.isLiveAvailability).toBe(false);
    expect(transit.options.some((o) => o.mode === "TRAIN")).toBe(true);
    expect(transit.options.some((o) => o.mode === "BUS")).toBe(true);
    expect(transit.advisories.some((a) => a.type === "MOUNTAIN_TRAVEL")).toBe(true);
    expect(transit.advisories.some((a) => a.type === "PERMIT_CHECK")).toBe(true);
    expect(transit.advisories.some((a) => a.type === "MONSOON_ADVISORY")).toBe(true);
  });

  it("trips circuit breaker after consecutive failures and stops cascading timeouts", async () => {
    const provider = `test-cb-${Date.now()}`;
    for (let i = 0; i < 3; i++) {
      await expect(
        withCircuitBreaker(
          provider,
          async () => {
            throw new Error("Upstream 503");
          },
          { failureThreshold: 3, cooldownSeconds: 30 }
        )
      ).rejects.toThrow("Upstream 503");
    }

    await expect(
      withCircuitBreaker(provider, async () => "ok", { failureThreshold: 3, cooldownSeconds: 30 })
    ).rejects.toThrow(/Circuit breaker open/);
  });
});
