import { verifyOriginCsrf } from "@/server/security/csrf";
import { requireAuth } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { collaborationService } from "@/server/services/collaboration.service";

export async function GET(_request, { params }) {
  try {
    await requireAuth();
    const { tripId } = await params;
    const items = await collaborationService.listPacking(tripId);
    return apiSuccess({ items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const body = await readJson(request);
    const item = await collaborationService.createPacking(tripId, user.id, body);
    return apiSuccess({ item }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request, { params }) {
  try {
    verifyOriginCsrf(request);
    await requireAuth();
    const { tripId } = await params;
    const body = await readJson(request);
    const result = await collaborationService.togglePacking(tripId, body);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    verifyOriginCsrf(request);
    await requireAuth();
    const { tripId } = await params;
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const result = await collaborationService.deletePacking(tripId, id);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
