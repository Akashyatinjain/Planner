import { prisma } from "@/lib/db";
import { redis } from "@/lib/redis";
import { getServerEnv } from "@/config/env";
import { apiV1Success, resolveRequestId } from "@/lib/response";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const requestId = resolveRequestId(request);
  const env = getServerEnv();

  let dbStatus = "connected";
  try {
    // Check the migration-dependent columns without reading any trip or job data.
    await prisma.$queryRaw`
      SELECT trip."creationKey", job."targetDayNumber"
      FROM "Trip" AS trip CROSS JOIN "GenerationJob" AS job
      LIMIT 0
    `;
  } catch (error) {
    const missingSchema = ["P2021", "P2022"].includes(error?.code) ||
      (error?.code === "P2010" && ["42P01", "42703"].includes(error.meta?.code));
    dbStatus = missingSchema ? "schema_missing" : "disconnected";
  }

  let redisStatus = "not_configured";
  if (redis) {
    try {
      if (redis.status === "wait") await redis.connect();
      const pong = await redis.ping();
      redisStatus = pong === "PONG" ? "connected" : "degraded";
    } catch {
      redisStatus = "disconnected";
    }
  }

  const healthy = dbStatus === "connected";
  return apiV1Success(
    {
      service: "TripCraft AI",
      version: "1.0.0",
      status: healthy ? (redisStatus === "disconnected" ? "degraded" : "healthy") : "unhealthy",
      checks: {
        database: dbStatus,
        redis: redisStatus,
      },
      capabilities: {
        ai: env.capabilities.gemini || env.capabilities.openai,
        places: env.capabilities.googlePlaces || env.capabilities.geoapify,
        routes: env.capabilities.googleRoutes || env.capabilities.openRouteService,
        weather: env.capabilities.openWeather,
        realtime: env.capabilities.ably,
        email: env.capabilities.email,
        storage: env.capabilities.cloudinary,
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: healthy ? 200 : 503,
      requestId,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
