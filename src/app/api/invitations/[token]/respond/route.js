import { verifyOriginCsrf } from "@/server/security/csrf";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { recordAuditLog } from "@/lib/audit";

const respondSchema = z.object({
  action: z.enum(["ACCEPT", "DECLINE"]),
});

export async function POST(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { token } = await params;
    const body = await readJson(request);
    const { action } = respondSchema.parse(body);

    const invite = await prisma.tripInvitation.findFirst({
      where: { token, tokenHash: null },
      include: { trip: { select: { ownerId: true } } },
    });

    if (!invite) {
      return apiError("Invitation not found.", 404);
    }

    if (invite.status !== "PENDING") {
      return apiError(`This invitation is ${invite.status.toLowerCase()}.`, 400);
    }

    if (invite.expiresAt < new Date()) {
      await prisma.tripInvitation.updateMany({
        where: { id: invite.id, status: "PENDING" },
        data: { status: "EXPIRED" },
      });
      return apiError("This invitation has expired.", 400);
    }

    if (invite.email && invite.email.toLowerCase() !== user.email.toLowerCase()) {
      return apiError("This invitation was issued to a different email address.", 403);
    }

    if (invite.email && !user.emailVerified) {
      return apiError("Verify your email address before responding to this invitation.", 403);
    }
    if (user.id === invite.trip.ownerId) return apiError("You already own this trip.", 400);

    const claimed = await prisma.$transaction(async (tx) => {
      const result = await tx.tripInvitation.updateMany({
        where: { id: invite.id, status: "PENDING", expiresAt: { gt: new Date() } },
        data: {
          status: invite.email ? (action === "ACCEPT" ? "ACCEPTED" : "DECLINED") : "PENDING",
        },
      });
      if (!result.count) return false;

      if (action === "ACCEPT") {
        await tx.tripMember.upsert({
          where: { tripId_userId: { tripId: invite.tripId, userId: user.id } },
          update: {},
          create: { tripId: invite.tripId, userId: user.id, role: invite.role },
        });
      }
      return true;
    });
    if (!claimed) return apiError("This invitation is no longer pending.", 409);
    if (action === "DECLINE") return apiSuccess({ status: "DECLINED" });

    await recordAuditLog({
      tripId: invite.tripId,
      userId: user.id,
      action: "INVITATION_ACCEPTED",
      entityType: "TripMember",
      details: { role: invite.role },
    });

    return apiSuccess({ status: "ACCEPTED", tripId: invite.tripId });
  } catch (error) {
    return handleApiError(error);
  }
}
