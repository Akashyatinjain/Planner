import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockJobRepo } = vi.hoisted(() => ({
  mockJobRepo: {
    findByIdempotencyKey: vi.fn(),
    findInFlightForTrip: vi.fn(),
    createJob: vi.fn(),
    attachBullJobId: vi.fn(),
    updateStage: vi.fn(),
    findById: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/authorization", () => ({
  requireTripAccess: vi.fn(async () => ({ user: { id: "u1" }, role: "EDITOR", trip: { id: "t1", ownerId: "u1" } })),
}));
vi.mock("@/lib/audit", () => ({ recordAuditLog: vi.fn(async () => null) }));
vi.mock("@/server/repositories/job.repository", () => ({
  jobRepository: mockJobRepo,
}));
vi.mock("@/server/planner/orchestrator", () => ({
  runItineraryGeneration: vi.fn(async ({ jobId }) => ({ jobId, completed: true })),
}));

import { enqueueItineraryGeneration } from "@/server/jobs/generation.queue";
import { itineraryService } from "@/server/services/itinerary.service";

describe("Integration: Generation Job Queue Lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.REDIS_URL;
  });

  it("prevents duplicate concurrent jobs for the same trip with 409 Conflict", async () => {
    mockJobRepo.findByIdempotencyKey.mockResolvedValue(null);
    mockJobRepo.findInFlightForTrip.mockResolvedValue({ id: "job-active", status: "FETCHING_DATA" });

    await expect(
      enqueueItineraryGeneration({ tripId: "t1", userId: "u1" })
    ).rejects.toThrow(/already running/i);
  });

  it("enqueues generation job idempotently and allows cancelling in-flight job", async () => {
    mockJobRepo.findByIdempotencyKey.mockResolvedValue(null);
    mockJobRepo.findInFlightForTrip.mockResolvedValue(null);
    mockJobRepo.createJob.mockResolvedValue({ id: "job-new", tripId: "t1", status: "QUEUED" });

    const res = await enqueueItineraryGeneration({ tripId: "t1", userId: "u1" });
    expect(res.job.id).toBe("job-new");
    expect(res.mode).toBe("local-detached");

    mockJobRepo.findById.mockResolvedValue({
      id: "job-new",
      tripId: "t1",
      requestedById: "u1",
      status: "FETCHING_DATA",
    });
    mockJobRepo.updateStage.mockResolvedValue({ id: "job-new", status: "CANCELLED" });

    const cancelled = await itineraryService.cancelJob("job-new", "u1");
    expect(cancelled.status).toBe("CANCELLED");
  });
});
