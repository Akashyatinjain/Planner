import { verifyOriginCsrf } from "@/server/security/csrf";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { isTripDocumentAsset } from "@/lib/cloudinary";
import { ValidationError } from "@/lib/errors";
import { safeExternalUrlSchema } from "@/server/security/url-validator";
import { recordAuditLog } from "@/lib/audit";

const docSchema = z.object({
  title: z.string().trim().min(1).max(160),
  category: z.enum(["TICKET", "HOTEL", "VISA_ID", "INSURANCE", "OTHER"]).default("OTHER"),
  fileUrl: safeExternalUrlSchema,
  fileType: z.string().max(100),
  fileSizeBytes: z.coerce.number().int().nonnegative(),
  publicId: z.string().nullable().optional(),
});

export async function GET(_request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "VIEWER");

    const documents = await prisma.document.findMany({
      where: { tripId },
      orderBy: { createdAt: "desc" },
      include: { uploadedBy: { select: { id: true, name: true } } },
    });
    return apiSuccess({ documents });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const { tripId } = await params;
    const { user } = await requireTripAccess(tripId, "EDITOR");
    const body = await readJson(request);
    const data = docSchema.parse(body);
    if (data.publicId && !isTripDocumentAsset(data.publicId, user.id, tripId)) {
      throw new ValidationError("Document upload does not belong to this trip.");
    }

    const doc = await prisma.document.create({
      data: {
        tripId,
        title: data.title,
        category: data.category,
        fileUrl: data.fileUrl,
        fileType: data.fileType,
        fileSizeBytes: data.fileSizeBytes,
        publicId: data.publicId || null,
        uploadedById: user.id,
      },
      include: { uploadedBy: { select: { id: true, name: true } } },
    });

    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "DOCUMENT_UPLOADED",
      entityType: "Document",
      entityId: doc.id,
      details: { title: doc.title, category: doc.category },
    });

    return apiSuccess({ document: doc }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
