import { requireAuth } from "@/lib/authorization";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";
import { shareExportService } from "@/server/services/share-export.service";

export async function GET(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    await requireAuth();
    const { tripId } = await params;
    const data = await shareExportService.listShareLinks(tripId);
    return apiV1Success(data, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/trips/[tripId]/share" });
  }
}

export async function POST(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const body = await readV1Json(request, { optional: true });
    const originUrl = new URL(request.url).origin;
    const data = await shareExportService.createOrUpdateShareLink(tripId, user.id, body, originUrl);
    return apiV1Success(data, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "POST /api/v1/trips/[tripId]/share" });
  }
}

export async function DELETE(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const { searchParams } = new URL(request.url);
    const linkId = searchParams.get("linkId");
    const data = await shareExportService.revokeShareLink(tripId, user.id, linkId);
    return apiV1Success(data, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "DELETE /api/v1/trips/[tripId]/share" });
  }
}
