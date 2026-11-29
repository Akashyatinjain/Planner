import { prisma } from "@/lib/db";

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

  async findByIdempotencyKey(idempotencyKey) {
    if (!idempotencyKey) return null;
    return prisma.generationJob.findUnique({
      where: { idempotencyKey },
    });
  },

  async findInFlightForTrip(tripId) {
    return prisma.generationJob.findFirst({
      where: {
        tripId,
        status: {
          in: [
            "QUEUED",
            "FETCHING_DATA",
            "VERIFYING_PLACES",
            "OPTIMIZING_ROUTES",
            "GENERATING",
            "VALIDATING",
          ],
        },
      },
      orderBy: { createdAt: "desc" },
    });
  },

  async createJob({ tripId, requestedById, idempotencyKey = null, bullJobId = null }) {
    return prisma.generationJob.create({
      data: {
        tripId,
        requestedById,
        idempotencyKey,
        bullJobId,
        status: "QUEUED",
        currentStage: "QUEUED",
        progressPct: STAGE_PROGRESS.QUEUED,
      },
    });
  },

  async attachBullJobId(jobId, bullJobId) {
    return prisma.generationJob.update({
      where: { id: jobId },
      data: { bullJobId: String(bullJobId) },
    });
  },

  async updateStage(jobId, status, extra = {}) {
    return prisma.generationJob.update({
      where: { id: jobId },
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
