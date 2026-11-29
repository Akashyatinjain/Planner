import { z } from "zod";
import { requireAuth } from "@/lib/authorization";
import { routesIntegrationService } from "@/server/integrations/maps/routes.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { enforceRateLimit } from "@/lib/rate-limit";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

const routeCalcSchema = z.object({
  points: z
    .array(
      z.object({
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
      })
    )
    .min(2)
    .max(25),
  mode: z.enum(["DRIVING", "WALKING", "CYCLING", "TRANSIT"]).optional().default("DRIVING"),
});

export async function POST(request) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    await enforceRateLimit(`v1:routes:calc:${user.id}`, 30, 60);
    const body = await readV1Json(request);
    const input = routeCalcSchema.parse(body);

    const [matrix, polyline] = await Promise.all([
      routesIntegrationService.computeMatrix(input.points, input.mode, { userId: user.id }),
      routesIntegrationService.computePolyline(input.points, input.mode),
    ]);

    let totalDistanceKm = 0;
    let totalDurationMin = 0;
    const legs = [];
    for (let i = 0; i < input.points.length - 1; i++) {
      const distanceKm = matrix.distancesKm[i]?.[i + 1] ?? 0;
      const durationMin = matrix.durationsMin[i]?.[i + 1] ?? 0;
      totalDistanceKm += distanceKm;
      totalDurationMin += durationMin;
      legs.push({ fromIndex: i, toIndex: i + 1, distanceKm, durationMin });
    }

    return apiV1Success(
      {
        mode: input.mode,
        totalDistanceKm: Math.round(totalDistanceKm * 100) / 100,
        totalDurationMin,
        legs,
        polyline,
        method: matrix.method,
        verificationStatus: matrix.verificationStatus,
        isApproximate: matrix.isApproximate,
        disclaimer: matrix.disclaimer || null,
      },
      { requestId }
    );
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "POST /api/v1/routes/calculate" });
  }
}
