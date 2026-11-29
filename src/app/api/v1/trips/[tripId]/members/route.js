import { requireAuth } from "@/lib/authorization";
import { collaborationService } from "@/server/services/collaboration.service";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function GET(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    await requireAuth();
    const { tripId } = await params;
    const data = await collaborationService.listMembersAndInvites(tripId);
    return apiV1Success(data, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/trips/[tripId]/members" });
  }
}
