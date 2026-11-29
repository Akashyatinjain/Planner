import { prisma } from "./db";

export async function recordAuditLog({ tripId = null, userId = null, action, entityType, entityId = null, details = null }) {
  try {
    return await prisma.auditLog.create({
      data: {
        tripId,
        userId,
        action,
        entityType,
        entityId,
        details: details || undefined,
      },
    });
  } catch (err) {
    console.error("[AUDIT_LOG_ERROR]", err);
    return null;
  }
}

export async function createNotification({
  userId,
  tripId = null,
  type = "SYSTEM",
  title,
  message,
  actionUrl = null,
  metadata = null,
}) {
  try {
    return await prisma.notification.create({
      data: {
        userId,
        tripId,
        type,
        title,
        message,
        actionUrl,
        metadata: metadata || undefined,
      },
    });
  } catch (err) {
    console.error("[NOTIFICATION_CREATE_ERROR]", err);
    return null;
  }
}
