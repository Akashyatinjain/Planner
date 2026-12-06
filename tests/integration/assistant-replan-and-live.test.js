import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockTx, mockPrisma } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    trip: {
      update: vi.fn(),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    itineraryDay: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    activity: {
      update: vi.fn(),
      updateMany: vi.fn(),
      findMany: vi.fn(async () => []),
      create: vi.fn(),
    },
    expense: { findMany: vi.fn(async () => []) },
    conversation: { update: vi.fn() },
    message: {
      create: vi.fn(async ({ data }) => ({ id: `msg-${Math.random()}`, ...data, createdAt: new Date() })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    budget: { updateMany: vi.fn() },
  };
  return {
    mockTx: tx,
    mockPrisma: {
      $transaction: vi.fn(async (cb) => cb(tx)),
      trip: { findUnique: vi.fn(), update: vi.fn() },
      itineraryDay: { findFirst: vi.fn() },
      activity: { findMany: vi.fn(async () => []) },
      expense: { findMany: vi.fn(async () => []) },
      conversation: {
        findFirst: vi.fn(async () => ({ id: "conv1", userId: "u1", tripId: "t1" })),
        create: vi.fn(async ({ data }) => ({ id: "conv1", ...data })),
      },
      message: {
        findFirst: vi.fn(),
        create: vi.fn(async ({ data }) => ({ id: `msg-${Math.random()}`, ...data, createdAt: new Date() })),
      },
    },
  };
});

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/authorization", () => ({
  requireTripAccess: vi.fn(async () => ({
    user: { id: "u1", name: "Tester", email: "tester@example.com" },
    role: "EDITOR",
    trip: {
      id: "t1",
      title: "Manali Weekend",
      ownerId: "u1",
      currency: "INR",
      version: 5,
      originName: "Delhi",
      destinationName: "Manali",
      durationDays: 2,
      adultsCount: 2,
      childrenCount: 0,
      totalBudget: 15000,
      totalBudgetMinor: 1500000n,
      transportModes: ["FLIGHT"],
      pace: "BALANCED",
      travelStyle: "STANDARD",
      startDate: new Date("2026-10-10"),
      endDate: new Date("2026-10-11"),
    },
  })),
}));
vi.mock("@/lib/audit", () => ({
  recordAuditLog: vi.fn(async () => null),
  createNotification: vi.fn(async () => null),
}));
vi.mock("@/lib/realtime", () => ({ publishTripEvent: vi.fn(async () => null) }));
vi.mock("@/lib/ai/provider", () => ({ generateStructuredJson: vi.fn(async () => ({ ok: false })) }));
vi.mock("@/server/planner/orchestrator", () => ({ runItineraryGeneration: vi.fn(async () => ({})) }));

import { ASSISTANT_TOOLS } from "@/lib/ai/assistant-tools";
import { assistantService } from "@/server/services/assistant.service";
import { itineraryService } from "@/server/services/itinerary.service";

const SAMPLE_TRIP = {
  id: "t1",
  title: "Manali Weekend",
  ownerId: "u1",
  currency: "INR",
  version: 5,
  originName: "Delhi",
  destinationName: "Manali",
  durationDays: 2,
  adultsCount: 2,
  childrenCount: 0,
  totalBudget: 15000,
  totalBudgetMinor: 1500000n,
  estimatedTotalCost: 9000,
  pace: "BALANCED",
  travelStyle: "STANDARD",
  transportModes: ["FLIGHT"],
  interests: ["Nature"],
  mustVisit: [],
  placesToAvoid: [],
  accommodations: [],
  transportSegments: [],
  days: [
    {
      id: "d1",
      dayNumber: 1,
      date: new Date("2026-10-10"),
      localDate: "2026-10-10",
      title: "Arrival Day",
      description: "First day",
      estimatedCost: 1500,
      activities: [
        {
          id: "a-done",
          title: "Morning Coffee",
          activityType: "FOOD",
          locationName: "Cafe",
          startTime: "09:00",
          endTime: "09:45",
          startMinute: 540,
          endMinute: 585,
          durationMinutes: 45,
          estimatedCost: 200,
          isCompleted: true,
          isLocked: false,
          delayMinutes: 0,
        },
        {
          id: "a-open",
          title: "Hadimba Devi Temple",
          activityType: "CULTURE",
          locationName: "Old Manali",
          startTime: "11:00",
          endTime: "12:15",
          startMinute: 660,
          endMinute: 735,
          durationMinutes: 75,
          estimatedCost: 100,
          isCompleted: false,
          isLocked: false,
          delayMinutes: 0,
        },
      ],
    },
    {
      id: "d2",
      dayNumber: 2,
      date: new Date("2026-10-11"),
      localDate: "2026-10-11",
      title: "Solang Valley",
      description: "Adventure day",
      estimatedCost: 2000,
      activities: [
        {
          id: "a-solang",
          title: "Solang Valley Ropeway",
          activityType: "ADVENTURE",
          locationName: "Solang",
          startTime: "10:00",
          endTime: "12:00",
          startMinute: 600,
          endMinute: 720,
          durationMinutes: 120,
          estimatedCost: 1500,
          isCompleted: false,
          isLocked: false,
          delayMinutes: 0,
        },
      ],
    },
  ],
};

describe("Assistant Natural Language Re-planning & Live Delay Mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.trip.findUnique.mockResolvedValue(SAMPLE_TRIP);
  });

  it("validates budget warnings cleanly without NaN undefined", async () => {
    const res = await ASSISTANT_TOOLS.validateItinerary({ tripId: "t1" });
    expect(res.warnings.every((w) => !String(w).includes("NaN") && !String(w).includes("undefined"))).toBe(true);
    expect(typeof res.budgetSummary.isWithinBudget).toBe("boolean");
  });

  it("handles NL delay, swap days, train switch, return deadline, and meal break proposals", async () => {
    const user = { id: "u1" };

    const late = await assistantService.chat({
      user,
      rawInput: { tripId: "t1", message: "We are running 2 hours late on Day 1" },
    });
    expect(late.assistantMessage.proposedAction?.type).toBe("REPORT_DELAY");
    expect(late.assistantMessage.proposedAction?.payload.delayMinutes).toBe(120);

    const swap = await assistantService.chat({
      user,
      rawInput: { tripId: "t1", message: "Please swap Day 1 and Day 2" },
    });
    expect(swap.assistantMessage.proposedAction?.type).toBe("SWAP_DAYS");
    expect(swap.assistantMessage.proposedAction?.payload).toEqual({ dayNumberA: 1, dayNumberB: 2 });

    const train = await assistantService.chat({
      user,
      rawInput: { tripId: "t1", message: "Use trains instead of flights please" },
    });
    expect(train.assistantMessage.proposedAction?.type).toBe("CHANGE_TRANSPORT_MODE");
    expect(train.assistantMessage.proposedAction?.payload.transportMode).toBe("TRAIN");

    const deadline = await assistantService.chat({
      user,
      rawInput: { tripId: "t1", message: "Need to reach College before Monday 8 AM" },
    });
    expect(deadline.assistantMessage.proposedAction?.type).toBe("UPDATE_TIMING_CONSTRAINTS");
    expect(deadline.assistantMessage.proposedAction?.payload.requiredReturnTime).toBe("08:00");
    expect(deadline.assistantMessage.proposedAction?.payload.returnLocationName).toBe("College");

    const lunch = await assistantService.chat({
      user,
      rawInput: { tripId: "t1", message: "Add a lunch break on Day 2" },
    });
    expect(lunch.assistantMessage.proposedAction?.type).toBe("ADD_ACTIVITY");
    expect(lunch.assistantMessage.proposedAction?.payload.dayId).toBe("d2");
  });

  it("shifts only upcoming incomplete activities in reportDelay without moving completed stops", async () => {
    mockTx.itineraryDay.findFirst.mockResolvedValue(SAMPLE_TRIP.days[0]);
    const res = await itineraryService.reportDelay("t1", "u1", {
      dayId: "d1",
      delayMinutes: 90,
      expectedVersion: 5,
    });

    expect(res.shiftedCount).toBe(1);
    expect(res.shifted[0]).toMatchObject({
      id: "a-open",
      startTime: "12:30",
      endTime: "13:45",
    });
    expect(mockTx.activity.update).toHaveBeenCalledTimes(1);
    expect(mockTx.activity.update.mock.calls[0][0].where.id).toBe("a-open");
  });
});
