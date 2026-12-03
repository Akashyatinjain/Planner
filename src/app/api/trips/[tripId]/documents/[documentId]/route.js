import { verifyOriginCsrf } from "@/server/security/csrf";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { deleteFromCloudinary, isTripDocumentAsset } from "@/lib/cloudinary";

export async function DELETE(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const { tripId, documentId } = await params;
    await requireTripAccess(tripId, "EDITOR");

    const doc = await prisma.document.findFirst({
      where: { id: documentId, tripId },
    });
    if (!doc) return apiError("Document not found.", 404);

    if (isTripDocumentAsset(doc.publicId, doc.uploadedById, tripId)) {
      await deleteFromCloudinary(
        doc.publicId,
        doc.fileType === "application/pdf" ? "raw" : "image"
      );
    }

    await prisma.document.delete({ where: { id: documentId } });
    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
