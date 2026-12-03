import { verifyOriginCsrf } from "@/server/security/csrf";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { sendTripInvitationEmail } from "@/lib/email";
import { createNotification, recordAuditLog } from "@/lib/audit";
import { getTripInviteUrl } from "@/lib/app-url";

const inviteSchema = z.object({
  email: z.string().trim().email().toLowerCase().nullable().optional(),
  role: z.enum(["EDITOR", "VIEWER"]).default("EDITOR"),
  expiresInDays: z.coerce.number().int().min(1).max(30).default(7),
});

export async function GET(_request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "OWNER");

    const invitations = await prisma.tripInvitation.findMany({
      where: { tripId },
      orderBy: { createdAt: "desc" },
      include: {
        invitedBy: { select: { id: true, name: true, email: true } },
      },
    });

    return apiSuccess({ invitations });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const { tripId } = await params;
    const { user, trip } = await requireTripAccess(tripId, "OWNER");
    const body = await readJson(request);
    const data = inviteSchema.parse(body);

    const token = crypto.randomBytes(24).toString("hex");
    const inviteUrl = getTripInviteUrl(token, new URL(request.url).origin);
    const expiresAt = new Date(Date.now() + data.expiresInDays * 24 * 60 * 60 * 1000);

    const invitation = await prisma.tripInvitation.create({
      data: {
        tripId,
        email: data.email || null,
        token,
        role: data.role,
        invitedById: user.id,
        expiresAt,
      },
    });

    let emailSent = false;
    if (data.email) {
      const delivery = await sendTripInvitationEmail({
        to: data.email,
        inviterName: user.name || user.email,
        tripTitle: trip.title,
        role: data.role,
        inviteUrl,
      });
      emailSent = Boolean(delivery?.ok && !delivery.devFallback);

      const invitedUser = await prisma.user.findUnique({
        where: { email: data.email },
        select: { id: true },
      });
      if (invitedUser) {
        await createNotification({
          userId: invitedUser.id,
          tripId,
          type: "INVITATION",
          title: `Invitation to "${trip.title}"`,
          message: `${user.name || user.email} invited you as ${data.role}.`,
          actionUrl: new URL(inviteUrl).pathname,
        });
      }
    }

    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "INVITATION_CREATED",
      entityType: "TripInvitation",
      entityId: invitation.id,
      details: { email: data.email || "share-link", role: data.role },
    });

    return apiSuccess({ invitation, inviteUrl, emailSent }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const { tripId } = await params;
    const { user } = await requireTripAccess(tripId, "OWNER");
    const { searchParams } = new URL(request.url);
    const inviteId = searchParams.get("inviteId");
    if (!inviteId) {
      return apiError("inviteId query parameter is required.", 400);
    }

    const revoked = await prisma.tripInvitation.updateMany({
      where: { id: inviteId, tripId, status: "PENDING" },
      data: { status: "REVOKED" },
    });
    if (!revoked.count) return apiError("Pending invitation not found.", 404);

    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "INVITATION_REVOKED",
      entityType: "TripInvitation",
      entityId: inviteId,
    });

    return apiSuccess({ revoked: true });
  } catch (error) {
    return handleApiError(error);
  }
}
