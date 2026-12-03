import { verifyOriginCsrf } from "@/server/security/csrf";
import { requireAuth } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { collaborationService } from "@/server/services/collaboration.service";

export async function GET(_request, { params }) {
  try {
    await requireAuth();
    const { tripId } = await params;
    const notes = await collaborationService.listNotes(tripId);
    return apiSuccess({ notes });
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
    const note = await collaborationService.saveNote(tripId, user.id, body);
    return apiSuccess({ note }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
