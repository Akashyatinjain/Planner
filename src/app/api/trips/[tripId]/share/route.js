import { verifyOriginCsrf } from "@/server/security/csrf";
import { requireAuth } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { shareExportService } from "@/server/services/share-export.service";

export async function POST(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { tripId } = await params;
    const body = await readJson(request, { optional: true });
    const originUrl = new URL(request.url).origin;
    const data = await shareExportService.createOrUpdateShareLink(tripId, user.id, body, originUrl);
    return apiSuccess(data);
  } catch (error) {
    return handleApiError(error);
  }
}
