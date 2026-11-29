import { requireAuth } from "@/lib/authorization";
import { collaborationService } from "@/server/services/collaboration.service";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

export async function GET(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    await requireAuth();
    const { tripId } = await params;
    const items = await collaborationService.listPacking(tripId);
    return apiV1Success({ items }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/trips/[tripId]/packing" });
  }
}

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const body = await readV1Json(request);
    const item = await collaborationService.createPacking(tripId, user.id, body);
    return apiV1Success({ item }, { status: 201, requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "POST /api/v1/trips/[tripId]/packing" });
  }
}

export async function PATCH(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    await requireAuth();
    const { tripId } = await params;
    const body = await readV1Json(request);
    const result = await collaborationService.togglePacking(tripId, body);
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "PATCH /api/v1/trips/[tripId]/packing" });
  }
}

export async function DELETE(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    await requireAuth();
    const { tripId } = await params;
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const result = await collaborationService.deletePacking(tripId, id);
    return apiV1Success(result, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "DELETE /api/v1/trips/[tripId]/packing" });
  }
}
