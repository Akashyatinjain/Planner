import { verifyOriginCsrf } from "@/server/security/csrf";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";

export async function DELETE(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const session = await auth();
    if (!session?.user?.id) {
      return apiError("Authentication required to modify saved destinations.", 401);
    }

    const { id } = await params;
    if (!id) {
      return apiError("Wishlist item or destination id is required.", 400);
    }

    const existing = await prisma.wishlistItem.findFirst({
      where: {
        userId: session.user.id,
        OR: [{ id }, { destinationId: id }],
      },
    });

    if (!existing) {
      return apiError("Saved destination was not found.", 404);
    }

    await prisma.wishlistItem.delete({
      where: { id: existing.id },
    });

    return apiSuccess({ deleted: true, id: existing.id, destinationId: existing.destinationId });
  } catch (error) {
    return handleApiError(error);
  }
}
