import { v2 as cloudinary } from "cloudinary";

const isConfigured = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
);

if (isConfigured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export function isCloudinaryConfigured() {
  return isConfigured;
}

/**
 * Upload a Buffer or base64 data URI to Cloudinary.
 */
export async function uploadToCloudinary(fileBuffer, options = {}) {
  if (!isConfigured) {
    throw new Error(
      "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in .env."
    );
  }

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder || "tripcraft-ai",
        resource_type: options.resourceType || "auto",
        allowed_formats: options.allowedFormats,
      },
      (error, result) => {
        if (error) return reject(error);
        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
          format: result.format,
          bytes: result.bytes,
        });
      }
    );
    uploadStream.end(fileBuffer);
  });
}

export async function deleteFromCloudinary(publicId, resourceType = "image") {
  if (!isConfigured || !publicId) return null;
  try {
    return await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
  } catch (err) {
    console.error("[CLOUDINARY_DELETE_ERROR]", err);
    return null;
  }
}

export function isTripDocumentAsset(publicId, userId, tripId) {
  const folder = "tripcraft-ai/" + userId + "/documents/" + tripId + "/";
  if (typeof publicId !== "string" || !publicId.startsWith(folder)) return false;
  return /^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?$/.test(publicId.slice(folder.length));
}
