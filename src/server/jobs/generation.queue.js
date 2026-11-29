import { Queue } from "bullmq";
import IORedis from "ioredis";
import { ConflictError } from "@/lib/errors";
import { logger } from "@/server/monitoring/logger";
import { jobRepository } from "@/server/repositories/job.repository";
import { runItineraryGeneration } from "@/server/planner/orchestrator";

export const ITINERARY_QUEUE_NAME = "itinerary-generation";

let queueInstance = null;

function createBullConnection() {
  if (!process.env.REDIS_URL) return null;
  return new IORedis(process.env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: true,
    retryStrategy(times) {
      if (times > 2) return null;
      return Math.min(times * 250, 1000);
    },
  });
}

async function getItineraryQueue() {
  if (!process.env.REDIS_URL) return null;
  if (queueInstance) return queueInstance;

  try {
    const connection = createBullConnection();
    if (!connection) return null;
    await connection.connect();
    await connection.ping();
    queueInstance = new Queue(ITINERARY_QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 3000,
        },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
    return queueInstance;
  } catch (err) {
    logger.warn("Redis/BullMQ unavailable; background inline fallback active in dev", {
      error: err.message,
    });
    return null;
  }
}

/**
 * Enqueue durable itinerary generation job cleanly (`202 Accepted` controller contract).
 */
export async function enqueueItineraryGeneration({
  tripId,
  userId,
  targetDayNumber = null,
  proposalId = null,
  idempotencyKey = null,
}) {
  if (idempotencyKey) {
    const existingIdem = await jobRepository.findByIdempotencyKey(idempotencyKey);
    if (existingIdem) {
      return { job: existingIdem, deduplicated: true, mode: existingIdem.bullJobId ? "bullmq" : "inline" };
    }
  }

  const active = await jobRepository.findInFlightForTrip(tripId);
  if (active) {
    throw new ConflictError("An itinerary generation job is already running for this trip.", [
      { activeJobId: active.id, status: active.status },
    ]);
  }

  const job = await jobRepository.createJob({
    tripId,
    requestedById: userId,
    idempotencyKey,
  });

  const queue = await getItineraryQueue();
  if (queue) {
    const bullJob = await queue.add(
      targetDayNumber ? "regenerate-day" : "generate-full",
      {
        jobId: job.id,
        tripId,
        userId,
        targetDayNumber,
        proposalId,
      },
      {
        jobId: `trip-${tripId}-${job.id}`,
      }
    );
    const updated = await jobRepository.attachBullJobId(job.id, bullJob.id);
    return { job: updated, deduplicated: false, mode: "bullmq" };
  }

  // Fallback for local dev/serverless environments lacking live Redis/worker daemon:
  // Only execute synchronously/detached if INLINE_JOB_FALLBACK !== "false".
  if (process.env.INLINE_JOB_FALLBACK === "false") {
    await jobRepository.updateStage(job.id, "FAILED", {
      errorCode: "QUEUE_UNAVAILABLE",
      errorMessage: "Background job queue unavailable.",
    });
    throw new Error("BullMQ queue unavailable and inline fallback disabled.");
  }

  // Trigger non-blocking execution on local Node runtime so caller receives 202 immediately
  setImmediate(async () => {
    try {
      await runItineraryGeneration({
        tripId,
        userId,
        jobId: job.id,
        targetDayNumber,
        proposalId,
      });
    } catch (err) {
      logger.error("Detached itinerary generation failed", {
        jobId: job.id,
        tripId,
        error: err,
      });
      await jobRepository
        .updateStage(job.id, "FAILED", {
          errorCode: err.code || "GENERATION_FAILED",
          errorMessage: err.message || "Itinerary generation failed.",
        })
        .catch(() => {});
    }
  });

  return { job, deduplicated: false, mode: "local-detached" };
}
