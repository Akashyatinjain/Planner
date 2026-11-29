import { z } from "zod";
import { requireAuth } from "@/lib/authorization";
import { collaborationService } from "@/server/services/collaboration.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

const voteSchema = z.object({
  targetType: z.enum(["DESTINATION", "ACTIVITY"]),
  targetId: z.string().min(1),
  value: z.number().int().min(-1).max(1).default(1),
});

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const body = await readV1Json(request);
    const input = voteSchema.parse(body);
    const vote = await collaborationService.upsertVote(tripId, user.id, input);
    return apiV1Success({ vote }, { status: 201, requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "POST /api/v1/trips/[tripId]/votes",
    });
  }
}
