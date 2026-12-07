import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockPrisma, mockTripRepo } = vi.hoisted(() => ({
  mockPrisma: {
    destination: { findFirst: vi.fn() },
    reservationReference: { createMany: vi.fn() },
    trip: { findUnique: vi.fn() },
  },
  mockTripRepo: {
    createWithDefaults: vi.fn(),
    updateOptimistic: vi.fn(),
    archiveTrip: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/authorization", () => ({
  requireTripAccess: vi.fn(async () => ({
    user: { id: "u1" },
    role: "OWNER",
    trip: { id: "t1", ownerId: "u1", version: 2, startDate: new Date("2026-12-01") },
  })),
}));
vi.mock("@/lib/geoapify", () => ({
  geocodeLocation: vi.fn(async () => ({
    latitude: 32.2432,
    longitude: 77.1892,
    country: "India",
    city: "Manali",
  })),
}));
vi.mock("@/lib/audit", () => ({ recordAuditLog: vi.fn(async () => null) }));
vi.mock("@/lib/redis", () => ({
  cacheGet: vi.fn(async () => null),
  cacheSet: vi.fn(async () => true),
}));
vi.mock("@/server/repositories/trip.repository", () => ({
  tripRepository: mockTripRepo,
  mapTripSummaryDto: (t) => t,
}));

import { tripService } from "@/server/services/trip.service";

describe("Integration: Trip Service Lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates trip with per-person budget scaling, normalized allocation buckets, and existing reservations", async () => {
    mockPrisma.destination.findFirst.mockResolvedValue({
      id: "dest-manali",
      coverImage: "https://images.unsplash.com/photo-1",
    });
    mockTripRepo.createWithDefaults.mockImplementation(async ({ data, destinations, budgetCategories }) => ({
      id: "trip-1",
      ...data,
      destinations,
      budgetCategories,
    }));

    const trip = await tripService.createTrip("u1", {
      originName: "Delhi",
      destinationName: "Manali, India",
      startDate: "2026-12-10",
      endDate: "2026-12-14",
      arrivalDate: "2026-12-11",
      arrivalTime: "06:30",
      requiredReturnDate: "2026-12-15",
      requiredReturnTime: "08:00",
      adultsCount: 2,
      childrenCount: 1,
      totalBudget: 10000,
      isPerPersonBudget: true,
      currency: "INR",
      existingReservations: [
        { entityType: "ACCOMMODATION", title: "Hotel Himalayan", confirmationCode: "PNR-88" },
      ],
    });

    expect(trip.totalBudget).toBe(30000);
    expect(trip.timezone).toBe("Asia/Kolkata");
    expect(mockTripRepo.createWithDefaults).toHaveBeenCalledTimes(1);
    const repoArg = mockTripRepo.createWithDefaults.mock.calls[0][0];
    expect(repoArg.data).toMatchObject({ arrivalDate: "2026-12-11", requiredReturnDate: "2026-12-15" });
    expect(repoArg.destinations[0].city).toBe("Manali");
    expect(repoArg.budgetCategories).toHaveLength(6);
    expect(repoArg.reservations).toMatchObject([{ title: "Hotel Himalayan" }]);
  });

  it("rejects updateTrip if return date precedes start date", async () => {
    await expect(
      tripService.updateTrip("t1", "u1", {
        startDate: "2026-12-15",
        endDate: "2026-12-10",
      })
    ).rejects.toThrow(/precede/i);
  });
});
