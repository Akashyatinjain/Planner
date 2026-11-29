import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/authorization";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, resolveRequestId } from "@/lib/response";

export async function POST(request) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();

    const result = await prisma.notification.updateMany({
      where: { userId: user.id, isRead: false },
      data: { isRead: true },
    });

    return apiV1Success({ markedCount: result.count }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "POST /api/v1/notifications/read-all" });
  }
}
