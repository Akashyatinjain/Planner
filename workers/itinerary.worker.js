import { register } from "node:module";

register("./alias-loader.mjs", import.meta.url);

const { Worker } = await import("bullmq");
const { default: IORedis } = await import("ioredis");
const { jobRepository } = await import("@/server/repositories/job.repository");
const { runItineraryGeneration } = await import("@/server/planner/orchestrator");
const { logger } = await import("@/server/monitoring/logger");

const QUEUE_NAME = "itinerary-generation";

if (!process.env.REDIS_URL) {
  console.error("[WORKER_FATAL] REDIS_URL is required to run workers/itinerary.worker.js");
  process.exit(1);
}

const connection = new IORedis(process.env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

const worker = new Worker(
  QUEUE_NAME,
  async (bullJob) => {
    const { jobId, tripId, userId, targetDayNumber = null, proposalId = null } = bullJob.data;
    logger.info("Worker picked up itinerary job", { jobId, tripId, bullJobId: bullJob.id });

    await jobRepository.updateStage(jobId, "FETCHING_DATA", {
      attempts: bullJob.attemptsMade + 1,
    });

    try {
      const result = await runItineraryGeneration({
        tripId,
        userId,
        jobId,
        targetDayNumber,
        proposalId,
      });
      return result;
    } catch (err) {
      logger.error("Worker job failure", { jobId, tripId, error: err });
      await jobRepository.updateStage(jobId, "FAILED", {
        errorCode: err.code || "WORKER_EXECUTION_ERROR",
        errorMessage: err.message || "Itinerary generation worker encountered an error.",
      });
      throw err;
    }
  },
  {
    connection,
    concurrency: Number(process.env.WORKER_CONCURRENCY || 3),
    lockDuration: 120_000,
  }
);

worker.on("completed", (job) => {
  logger.info("Worker completed job", { bullJobId: job.id, jobId: job.data?.jobId });
});

worker.on("failed", (job, err) => {
  logger.warn("Worker job failed", { bullJobId: job?.id, error: err?.message });
});

async function shutdown(signal) {
  logger.info(`Received ${signal}; shutting down itinerary worker cleanly...`);
  await worker.close();
  await connection.quit();
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
