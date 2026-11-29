import { requireAuth } from "@/lib/authorization";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";
import { assistantService } from "@/server/services/assistant.service";

export async function GET(request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const tripId = searchParams.get("tripId") || null;
    const conversations = await assistantService.listConversations(user.id, tripId);
    return apiV1Success({ conversations }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, {
      requestId,
      route: "GET /api/v1/assistant/conversations",
    });
  }
}
