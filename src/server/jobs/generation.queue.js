import { Queue } from "bullmq";
import IORedis from "ioredis";
import { after } from "next/server";
import { BadRequestError, ServiceUnavailableError, AppError } from "@/lib/errors";
import { hashToken } from "@/server/security/tokens";
import { logger } from "@/server/monitoring/logger";
import { jobRepository } from "@/server/repositories/job.repository";
import { runItineraryGeneration } from "@/server/planner/orchestrator";

export const ITINERARY_QUEUE_NAME = "itinerary-generation";

let queuePromise;

async function connectItineraryQueue() {
  const connection = new IORedis(process.env.REDIS_URL, {
    maxRetriesPerRequest: 1,
    enableReadyCheck: false,
    lazyConnect: true,
    connectTimeout: 5000,
    commandTimeout: 5000,
    retryStrategy: (attempt) => attempt === 1 ? 250 : null,
  });
  connection.on("error", () => {});
  try {
    await connection.connect();
    await connection.ping();
    const queue = new Queue(ITINERARY_QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 3000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
    queue.on("error", () => {});
    connection.once("end", () => { queuePromise = null; });
    return queue;
  } catch {
    connection.disconnect();
    logger.warn("Generation queue could not connect to Redis");
    return null;
  }
}

async function getItineraryQueue() {
  if (!process.env.REDIS_URL) return null;
  queuePromise ??= connectItineraryQueue();
  const queue = await queuePromise;
  if (!queue) queuePromise = null;
  return queue;
}

export async function enqueueItineraryGeneration({
  tripId,
  userId,
  targetDayNumber = null,
  proposalId = null,
  idempotencyKey = null,
  timingUpdate,
}) {
  if (idempotencyKey?.length > 200) throw new BadRequestError("The idempotency key is too long.");
  const requestKey = idempotencyKey
    ? hashToken(JSON.stringify([tripId, userId, targetDayNumber, proposalId, idempotencyKey]))
    : null;
  const { job, deduplicated } = await jobRepository.reserveJob({
    tripId,
    requestedById: userId,
    targetDayNumber,
    requestKey,
    legacyKey: idempotencyKey,
    timingUpdate,
  });
  if (deduplicated) {
    return { job, deduplicated, mode: job.bullJobId ? "bullmq" : "inline" };
  }

  const params = { jobId: job.id, tripId, userId, targetDayNumber, proposalId };
  const queue = await getItineraryQueue();
  if (queue) {
    let bullJob;
    try {
      bullJob = await queue.add(targetDayNumber ? "regenerate-day" : "generate-full", params, {
        jobId: `trip-${tripId}-${job.id}`,
      });
    } catch (error) {
      logger.error("Could not enqueue itinerary job", { jobId: job.id, error });
      await jobRepository.updateStage(job.id, "FAILED", {
        errorCode: "QUEUE_UNAVAILABLE",
        errorMessage: "Background job queue is temporarily unavailable.",
      }, ["QUEUED"]);
      throw new ServiceUnavailableError("Background job queue is temporarily unavailable.");
    }

    const queuedJob = await jobRepository.attachBullJobId(job.id, bullJob.id).catch((error) => {
      logger.warn("Could not record queue reference", { jobId: job.id, error });
      return job;
    });
    return { job: queuedJob, deduplicated: false, mode: "bullmq" };
  }

  if (process.env.INLINE_JOB_FALLBACK === "false") {
    await jobRepository.updateStage(job.id, "FAILED", {
      errorCode: "QUEUE_UNAVAILABLE",
      errorMessage: "Background job queue is temporarily unavailable.",
    }, ["QUEUED"]);
    throw new ServiceUnavailableError("Background job queue is temporarily unavailable.");
  }

  const run = async () => {
    try {
      await runItineraryGeneration(params);
    } catch (error) {
      logger.error("Inline itinerary generation failed", { jobId: job.id, tripId, error });
      await jobRepository.updateStage(job.id, "FAILED", {
        errorCode: error instanceof AppError ? error.code : "GENERATION_FAILED",
        errorMessage: error instanceof AppError ? error.message : "Itinerary generation failed. Try again shortly.",
      }).catch(() => {});
    }
  };
  if (process.env.VERCEL === "1") after(run);
  else setImmediate(run);

  return { job, deduplicated: false, mode: "local-detached" };
}
