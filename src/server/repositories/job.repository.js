import { prisma } from "@/lib/db";
import { ConflictError } from "@/lib/errors";
import { lockTripWrites } from "./base";

export const TERMINAL_JOB_STATUSES = ["COMPLETED", "FAILED", "CANCELLED"];

const STAGE_PROGRESS = {
  QUEUED: 5,
  FETCHING_DATA: 20,
  VERIFYING_PLACES: 40,
  OPTIMIZING_ROUTES: 60,
  GENERATING: 78,
  VALIDATING: 92,
  COMPLETED: 100,
  FAILED: 100,
  CANCELLED: 100,
};

export const jobRepository = {
  async findById(jobId) {
    return prisma.generationJob.findUnique({
      where: { id: jobId },
      include: {
        trip: {
          select: { id: true, title: true, ownerId: true, version: true },
        },
      },
    });
  },

  async reserveJob({ tripId, requestedById, targetDayNumber, requestKey, legacyKey, timingUpdate }) {
    return prisma.$transaction(async (tx) => {
      // A trip row serializes reservation across web processes without changing its version.
      await lockTripWrites(tx, tripId);
      if (requestKey) {
        const previous = await tx.generationJob.findFirst({
          where: {
            tripId,
            requestedById,
            idempotencyKey: { in: [requestKey, legacyKey] },
            targetDayNumber,
          },
        });
        if (previous) return { job: previous, deduplicated: true };
      }

      // Detached work may disappear when the instance is replaced.
      await tx.generationJob.updateMany({
        where: {
          tripId,
          bullJobId: null,
          status: { notIn: TERMINAL_JOB_STATUSES },
          updatedAt: { lt: new Date(Date.now() - 30 * 60_000) },
        },
        data: {
          status: "FAILED",
          currentStage: "FAILED",
          progressPct: 100,
          errorCode: "JOB_INTERRUPTED",
          errorMessage: "This generation was interrupted. Start a new generation to try again.",
        },
      });

      const active = await tx.generationJob.findFirst({
        where: { tripId, status: { notIn: TERMINAL_JOB_STATUSES } },
        select: { id: true, status: true },
      });
      if (active) {
        throw new ConflictError("An itinerary generation job is already running for this trip.", [
          { activeJobId: active.id, status: active.status },
        ]);
      }

      if (timingUpdate) {
        const { timingChanges, tripVersion } = timingUpdate;
        const claim = await tx.trip.updateMany({
          where: { id: tripId, version: tripVersion },
          data: { ...timingChanges, version: { increment: 1 } },
        });
        if (claim.count === 0) throw new ConflictError("Trip changed while saving the travel times. Refresh and try again.");
      }
      const job = await tx.generationJob.create({
        data: {
          tripId,
          requestedById,
          targetDayNumber,
          idempotencyKey: requestKey,
          status: "QUEUED",
          currentStage: "QUEUED",
          progressPct: STAGE_PROGRESS.QUEUED,
        },
      });
      return { job, deduplicated: false };
    }, { maxWait: 5000, timeout: 10000 });
  },

  async attachBullJobId(jobId, bullJobId) {
    return prisma.generationJob.update({
      where: { id: jobId },
      data: { bullJobId: String(bullJobId) },
    });
  },

  async updateStage(jobId, status, extra = {}, expectedStatuses) {
    const [updated] = await prisma.generationJob.updateManyAndReturn({
      where: { id: jobId, status: expectedStatuses ? { in: expectedStatuses } : { notIn: TERMINAL_JOB_STATUSES } },
      data: {
        status,
        currentStage: status,
        progressPct: STAGE_PROGRESS[status] ?? 0,
        ...(status === "FETCHING_DATA" && !extra.startedAt ? { startedAt: new Date() } : {}),
        ...(status === "COMPLETED" ? { completedAt: new Date() } : {}),
        ...(status === "CANCELLED" ? { cancelledAt: new Date() } : {}),
        ...extra,
      },
    });
    return updated ?? prisma.generationJob.findUnique({ where: { id: jobId } });
  },

  async isCancelled(jobId) {
    const job = await prisma.generationJob.findUnique({
      where: { id: jobId },
      select: { status: true },
    });
    return !job || job.status === "CANCELLED";
  },

  async listRecent(limit = 30) {
    return prisma.generationJob.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        tripId: true,
        status: true,
        currentStage: true,
        progressPct: true,
        attempts: true,
        errorCode: true,
        errorMessage: true,
        metricsJson: true,
        startedAt: true,
        completedAt: true,
        createdAt: true,
      },
    });
  },
};
