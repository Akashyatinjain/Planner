import { z } from "zod";
import { requireAuth } from "@/lib/authorization";
import { routesIntegrationService } from "@/server/integrations/maps/routes.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { enforceRateLimit } from "@/lib/rate-limit";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

const matrixSchema = z.object({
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
    await enforceRateLimit(`v1:routes:matrix:${user.id}`, 30, 60);
    const body = await readV1Json(request);
    const input = matrixSchema.parse(body);

    const matrix = await routesIntegrationService.computeMatrix(input.points, input.mode, {
      userId: user.id,
    });
    return apiV1Success(matrix, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "POST /api/v1/routes/matrix" });
  }
}
