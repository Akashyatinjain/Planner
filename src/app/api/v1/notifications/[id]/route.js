import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/authorization";
import { NotFoundError } from "@/lib/errors";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function PATCH(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { id } = await params;

    const updated = await prisma.notification.updateMany({
      where: { id, userId: user.id },
      data: { isRead: true },
    });
    if (updated.count === 0) throw new NotFoundError("Notification not found.");

    return apiV1Success({ updated: true, id }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "PATCH /api/v1/notifications/[id]" });
  }
}
