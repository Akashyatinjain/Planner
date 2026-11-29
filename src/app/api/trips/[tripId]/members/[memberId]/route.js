import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { recordAuditLog } from "@/lib/audit";

const updateMemberSchema = z.object({
  role: z.enum(["OWNER", "EDITOR", "VIEWER"]),
});

export async function PATCH(request, { params }) {
  try {
    const { tripId, memberId } = await params;
    const { user, trip } = await requireTripAccess(tripId, "OWNER");
    const body = await readJson(request);
    const { role } = updateMemberSchema.parse(body);

    const member = await prisma.tripMember.findFirst({
      where: { id: memberId, tripId },
    });
    if (!member) {
      return apiError("Trip member not found.", 404);
    }

    if (role === "OWNER") {
      if (member.userId === trip.ownerId) return apiSuccess({ transferred: true });
      // Transfer trip ownership cleanly inside a transaction
      await prisma.$transaction([
        prisma.trip.update({
          where: { id: tripId, ownerId: trip.ownerId },
          data: { ownerId: member.userId, version: { increment: 1 } },
        }),
        prisma.tripMember.update({
          where: { id: member.id },
          data: { role: "OWNER" },
        }),
        prisma.tripMember.updateMany({
          where: { tripId, userId: trip.ownerId },
          data: { role: "EDITOR" },
        }),
      ]);

      await recordAuditLog({
        tripId,
        userId: user.id,
        action: "OWNERSHIP_TRANSFERRED",
        entityType: "Trip",
        entityId: tripId,
        details: { newOwnerId: member.userId },
      });

      return apiSuccess({ transferred: true });
    }

    if (member.userId === trip.ownerId) {
      return apiError("Transfer ownership before downgrading the current owner.", 400);
    }

    const updated = await prisma.tripMember.update({
      where: { id: member.id },
      data: { role },
    });

    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "MEMBER_ROLE_CHANGED",
      entityType: "TripMember",
      entityId: member.id,
      details: { role },
    });

    return apiSuccess({ member: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request, { params }) {
  try {
    const { tripId, memberId } = await params;
    const { user, trip } = await requireTripAccess(tripId, "OWNER");

    const member = await prisma.tripMember.findFirst({
      where: { id: memberId, tripId },
    });
    if (!member) {
      return apiError("Trip member not found.", 404);
    }

    if (member.userId === trip.ownerId) {
      return apiError("The trip owner cannot be removed.", 400);
    }

    await prisma.tripMember.delete({ where: { id: member.id } });
    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "MEMBER_REMOVED",
      entityType: "TripMember",
      entityId: member.id,
      details: { removedUserId: member.userId },
    });

    return apiSuccess({ removed: true });
  } catch (error) {
    return handleApiError(error);
  }
}
