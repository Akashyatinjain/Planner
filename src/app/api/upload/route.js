import { requireAuth } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { isCloudinaryConfigured, uploadToCloudinary } from "@/lib/cloudinary";
import { enforceRateLimit } from "@/lib/rate-limit";
import { verifyOriginCsrf } from "@/server/security/csrf";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

export async function POST(request) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    await enforceRateLimit(`upload:${user.id}`, 15, 300);

    if (!isCloudinaryConfigured()) {
      return apiError("File upload service is temporarily unavailable.", 503);
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const folder = String(formData.get("folder") || "uploads").replace(/[^a-zA-Z0-9/_-]/g, "");

    if (!file || typeof file.arrayBuffer !== "function") {
      return apiError("No file provided.", 400);
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return apiError("Unsupported file type. Allowed: JPEG, PNG, WebP, GIF, PDF.", 400);
    }

    if (file.size > MAX_BYTES) {
      return apiError("File exceeds maximum allowed size of 5 MB.", 400);
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const uploaded = await uploadToCloudinary(buffer, {
      folder: `tripcraft-ai/${user.id}/${folder}`,
      resourceType: file.type === "application/pdf" ? "raw" : "image",
    });

    return apiSuccess({
      ...uploaded,
      fileName: file.name,
      fileType: file.type,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
