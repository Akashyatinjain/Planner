import { describe, expect, it, vi } from "vitest";

const { prisma, personalize } = vi.hoisted(() => ({
  prisma: {
    trip: { findUnique: vi.fn() },
    destination: { findFirst: vi.fn() },
    $transaction: vi.fn(),
  },
  personalize: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ prisma }));
vi.mock("@/lib/audit", () => ({ recordAuditLog: vi.fn() }));
vi.mock("@/lib/realtime", () => ({ publishTripEvent: vi.fn(async () => null) }));
vi.mock("@/server/integrations/ai/personalizer", () => ({
  personalizeItineraryWithAi: personalize,
}));
vi.mock("@/server/integrations/places/places.service", () => ({
  placesIntegrationService: {
    searchDestinations: vi.fn(async () => ({ results: [] })),
    searchNearbyPlaces: vi.fn(async () => ({ places: [] })),
  },
}));
vi.mock("@/server/integrations/hotels/hotels.service", () => ({
  hotelsIntegrationService: { searchStays: vi.fn(async () => ({ results: [] })) },
}));
vi.mock("@/server/integrations/transport/transport.service", () => ({
  getRegionalTravelAdvisories: () => [],
  transportIntegrationService: { searchTransport: vi.fn(async () => ({ options: [] })) },
}));
vi.mock("@/server/integrations/weather/weather.service", () => ({
  weatherIntegrationService: { getWeather: vi.fn(async () => ({ daily: [] })) },
}));

import { runItineraryGeneration } from "@/server/planner/orchestrator";

describe("Udaipur itinerary generation", () => {
  it("saves four detailed days, uses the same group budget for a single-day rerun, and preserves locks", async () => {
    const existingDays = [];
    const trip = {
      id: "trip-udaipur",
      version: 1,
      destinationName: "Udaipur, India",
      originName: "Jaipur, India",
      destinationLat: 24.58,
      destinationLng: 73.69,
      destinationCountry: "India",
      startDate: new Date("2026-12-17"),
      endDate: new Date("2026-12-20"),
      preferredWakeTime: "07:00",
      durationDays: 4,
      adultsCount: 2,
      childrenCount: 0,
      currency: "INR",
      totalBudget: 30000,
      totalBudgetMinor: 3000000n,
      pace: "BALANCED",
      travelStyle: "STANDARD",
      transportModes: ["TRAIN"],
      includesTransport: true,
      includesAccommodation: true,
      days: existingDays,
    };
    const tx = {
      trip: { updateMany: vi.fn(async () => ({ count: 1 })) },
      itinerary: { upsert: vi.fn(async () => ({ id: "itinerary" })) },
      itineraryVersion: { findFirst: vi.fn(), create: vi.fn() },
      itineraryDay: {
        findMany: vi.fn(async () => existingDays),
        create: vi.fn(async ({ data }) => {
          const row = { ...data, id: `day-${data.dayNumber}`, activities: [] };
          existingDays.push(row);
          return row;
        }),
        update: vi.fn(async ({ where, data }) =>
          Object.assign(
            existingDays.find((day) => day.id === where.id),
            data
          )
        ),
      },
      activity: {
        create: vi.fn(async ({ data }) => {
          const row = { ...data, id: `activity-${tx.activity.create.mock.calls.length}` };
          existingDays.find((day) => day.id === data.dayId).activities.push(row);
          return row;
        }),
        deleteMany: vi.fn(async ({ where }) => {
          const day = existingDays.find((item) => item.id === where.dayId);
          day.activities = day.activities.filter((activity) => activity.isLocked);
        }),
        update: vi.fn(),
      },
      routeSegment: { createMany: vi.fn(), deleteMany: vi.fn() },
      budget: { upsert: vi.fn() },
    };
    prisma.trip.findUnique.mockResolvedValue(trip);
    prisma.destination.findFirst.mockResolvedValue(null);
    prisma.$transaction.mockImplementation((run) => run(tx));
    personalize.mockResolvedValue({
      ok: true,
      provider: "fixture",
      model: "fixture",
      data: {
        tripSummary: "Udaipur travel plan",
        travelTips: [],
        packingList: [],
        days: [{ dayNumber: 1, selectedCandidateIds: ["udaipur:city-palace"] }],
      },
    });

    const first = await runItineraryGeneration({ tripId: trip.id, userId: "traveller" });
    expect(first.validation.violations).toEqual([]);
    expect(existingDays).toHaveLength(4);
    expect(
      existingDays.map((day) => day.activities.filter((act) => act.bookingUrl).length)
    ).toEqual([4, 4, 4, 4]);
    expect(tx.budget.upsert.mock.calls[0][0].create.estimatedMinor).toBe(
      BigInt(first.budgetSummary.estimatedTotalMinor)
    );

    const locked = existingDays[0].activities.find(
      (activity) => activity.title === "City Palace Museum"
    );
    locked.isLocked = true;
    const otherDays = existingDays.slice(1).map((day) => day.activities.slice());
    const rerun = await runItineraryGeneration({
      tripId: trip.id,
      userId: "traveller",
      targetDayNumber: 1,
    });
    expect(rerun.validation.violations).toEqual([]);
    expect(
      existingDays[0].activities.filter((activity) => activity.title === locked.title)
    ).toEqual([locked]);
    expect(existingDays.slice(1).map((day) => day.activities)).toEqual(otherDays);
    expect(rerun.budgetSummary.breakdownMinor.activities).toBe(
      first.budgetSummary.breakdownMinor.activities
    );
    expect(tx.itineraryVersion.create).toHaveBeenCalled();
  });
});
