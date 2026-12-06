import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { AuthorizationError, BadRequestError, ConflictError, NotFoundError } from "@/lib/errors";
import { recordAuditLog, createNotification } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";
import { sendTripInvitationEmail } from "@/lib/email";
import { getTripInviteUrl } from "@/lib/app-url";
import { generateSecureToken, hashToken } from "@/server/security/tokens";
import { collaborationRepository } from "@/server/repositories/collaboration.repository";

const inviteSchema = z.object({
  email: z.string().trim().email().nullable().optional(),
  role: z.enum(["EDITOR", "VIEWER"]).default("EDITOR"),
  expiresInDays: z.coerce.number().int().min(1).max(30).default(7),
});

const commentCreateSchema = z.object({
  content: z.string().trim().min(1).max(1500),
  activityId: z.string().nullable().optional(),
  parentId: z.string().nullable().optional(),
});

const noteUpsertSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1).max(160),
  content: z.string().max(10_000),
  expectedVersion: z.coerce.number().int().optional(),
});

const memberRoleSchema = z.object({
  role: z.enum(["OWNER", "EDITOR", "VIEWER"]),
});

const packingCreateSchema = z.object({
  label: z.string().trim().min(1).max(160),
  category: z.string().trim().max(60).default("Essentials"),
  priority: z.enum(["MANDATORY", "OPTIONAL"]).optional().default("MANDATORY"),
  quantity: z.coerce.number().int().min(1).max(99).optional().default(1),
  notes: z.string().trim().max(300).nullable().optional(),
  assignedToId: z.string().nullable().optional(),
});

const packingUpdateSchema = z.object({
  id: z.string().min(1),
  isPacked: z.boolean(),
});

export const collaborationService = {
  async listMembersAndInvites(tripId) {
    const { trip, role } = await requireTripAccess(tripId, "VIEWER");
    const [members, invitations] = await Promise.all([
      collaborationRepository.listMembers(tripId),
      role === "OWNER" ? prisma.tripInvitation.findMany({
        where: { tripId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true, email: true, role: true, status: true, expiresAt: true, createdAt: true,
          invitedBy: { select: { id: true, name: true, email: true } },
        },
      }) : [],
    ]);

    return {
      ownerId: trip.ownerId,
      members,
      invitations: invitations.map((inv) => ({
        id: inv.id,
        email: inv.email,
        role: inv.role,
        status: inv.status,
        expiresAt: inv.expiresAt,
        createdAt: inv.createdAt,
        invitedBy: inv.invitedBy,
      })),
    };
  },

  async createInvitation(tripId, userId, rawInput, originUrl) {
    const { user, trip } = await requireTripAccess(tripId, "OWNER");
    const input = inviteSchema.parse(rawInput);

    const { rawToken, tokenHash } = generateSecureToken(32);
    const expiresAt = new Date(Date.now() + input.expiresInDays * 86_400_000);

    const invitation = await prisma.tripInvitation.create({
      data: {
        tripId,
        email: input.email ? input.email.toLowerCase() : null,
        token: tokenHash.slice(0, 32), // Avoid storing raw token in token column while remaining unique
        tokenHash,
        role: input.role,
        invitedById: user.id,
        expiresAt,
      },
    });

    const inviteUrl = getTripInviteUrl(rawToken, originUrl);

    if (input.email) {
      await sendTripInvitationEmail({
        to: invitation.email,
        inviterName: user.name || user.email,
        tripTitle: trip.title,
        role: input.role,
        inviteUrl,
      });
    }

    await recordAuditLog({
      tripId,
      userId,
      action: "INVITATION_CREATED",
      entityType: "TripInvitation",
      entityId: invitation.id,
      details: { email: invitation.email, role: invitation.role },
    });

    const { token, tokenHash: storedHash, ...publicInvitation } = invitation;
    return { invitation: publicInvitation, inviteUrl };
  },

  async revokeInvitation(tripId, invitationId, userId) {
    await requireTripAccess(tripId, "OWNER");
    const existing = await prisma.tripInvitation.findFirst({
      where: { id: invitationId, tripId },
    });
    if (!existing) throw new NotFoundError("Invitation not found.");

    const updated = await prisma.tripInvitation.update({
      where: { id: invitationId },
      data: { status: "REVOKED" },
    });

    await recordAuditLog({
      tripId,
      userId,
      action: "INVITATION_REVOKED",
      entityType: "TripInvitation",
      entityId: invitationId,
    });
    return updated;
  },

  async respondToInvitation(rawToken, user, action = "ACCEPT") {
    const tokenHash = hashToken(rawToken);
    const invite = await collaborationRepository.findInvitationByTokenOrHash(rawToken, tokenHash);
    if (!invite) throw new NotFoundError("Invitation not found.");

    if (invite.status !== "PENDING") {
      throw new BadRequestError(`Invitation is already ${invite.status.toLowerCase()}.`);
    }
    if (invite.expiresAt < new Date()) {
      await prisma.tripInvitation.updateMany({
        where: { id: invite.id, status: "PENDING", expiresAt: { lte: new Date() } },
        data: { status: "EXPIRED" },
      });
      throw new BadRequestError("This invitation link has expired.");
    }

    if (invite.email && invite.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new AuthorizationError("This invitation was issued for a different email address.");
    }

    if (invite.email && !user.emailVerified) {
      throw new AuthorizationError("Verify your email address before responding to this invitation.");
    }
    if (invite.trip.ownerId === user.id) throw new BadRequestError("You already own this trip.");

    const membership = await prisma.$transaction(async (tx) => {
      const claimed = await tx.tripInvitation.updateMany({
        where: { id: invite.id, status: "PENDING", expiresAt: { gt: new Date() } },
        data: { status: action === "DECLINE" ? "DECLINED" : "ACCEPTED" },
      });
      if (!claimed.count) throw new ConflictError("This invitation is no longer pending.");
      if (action === "DECLINE") return null;
      return tx.tripMember.upsert({
        where: { tripId_userId: { tripId: invite.tripId, userId: user.id } },
        update: {},
        create: { tripId: invite.tripId, userId: user.id, role: invite.role },
      });
    });
    if (!membership) return { declined: true, tripId: invite.tripId };

    await createNotification({
      userId: invite.invitedById,
      tripId: invite.tripId,
      type: "INVITATION",
      title: "Invitation Accepted",
      message: `${user.name || user.email} joined "${invite.trip.title}" as ${membership.role}.`,
      actionUrl: `/trips/${invite.tripId}/collaborators`,
    });

    await recordAuditLog({
      tripId: invite.tripId,
      userId: user.id,
      action: "INVITATION_ACCEPTED",
      entityType: "TripMember",
      entityId: user.id,
      details: { role: membership.role },
    });

    return { accepted: true, tripId: invite.tripId, role: membership.role };
  },

  async listComments(tripId) {
    await requireTripAccess(tripId, "VIEWER");
    return prisma.comment.findMany({
      where: { tripId },
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, name: true, image: true } },
        activity: { select: { id: true, title: true } },
      },
    });
  },

  async createComment(tripId, userId, rawInput) {
    await requireTripAccess(tripId, "VIEWER");
    const parsed = commentCreateSchema.parse(rawInput);

    if (parsed.activityId) {
      const activity = await prisma.activity.findFirst({
        where: { id: parsed.activityId, tripId },
        select: { id: true },
      });
      if (!activity) throw new NotFoundError("Activity not found for this trip.");
    }

    if (parsed.parentId) {
      const parent = await prisma.comment.findFirst({
        where: { id: parsed.parentId, tripId },
        select: { id: true },
      });
      if (!parent) throw new NotFoundError("Parent comment not found for this trip.");
    }

    const comment = await prisma.comment.create({
      data: {
        tripId,
        userId,
        content: parsed.content,
        activityId: parsed.activityId || null,
        parentId: parsed.parentId || null,
      },
      include: {
        user: { select: { id: true, name: true, image: true } },
        activity: { select: { id: true, title: true } },
      },
    });

    await recordAuditLog({
      tripId,
      userId,
      action: "COMMENT_CREATED",
      entityType: "Comment",
      entityId: comment.id,
    });
    await publishTripEvent(tripId, "collaboration.updated", { actorId: userId });

    return comment;
  },

  async deleteComment(tripId, commentId, userId) {
    const { role } = await requireTripAccess(tripId, "VIEWER");
    const existing = await prisma.comment.findFirst({ where: { id: commentId, tripId } });
    if (!existing) throw new NotFoundError("Comment not found.");
    if (existing.userId !== userId && role !== "OWNER") {
      throw new AuthorizationError("Only the author or trip owner can delete this comment.");
    }
    await prisma.comment.delete({ where: { id: commentId } });
    return { deleted: true };
  },

  async upsertVote(tripId, userId, { targetType, targetId, value = 1 }) {
    await requireTripAccess(tripId, "VIEWER");
    const safeVal = value >= 0 ? 1 : -1;
    return prisma.vote.upsert({
      where: {
        tripId_userId_targetType_targetId: {
          tripId,
          userId,
          targetType,
          targetId,
        },
      },
      update: { value: safeVal },
      create: { tripId, userId, targetType, targetId, value: safeVal },
    });
  },

  async saveNote(tripId, userId, rawInput) {
    await requireTripAccess(tripId, "EDITOR");
    const parsed = noteUpsertSchema.parse(rawInput);

    if (parsed.id) {
      return collaborationRepository.updateSharedNoteOptimistic(
        parsed.id,
        tripId,
        parsed.expectedVersion,
        { title: parsed.title, content: parsed.content },
        userId
      );
    }

    return prisma.sharedNote.create({
      data: {
        tripId,
        title: parsed.title,
        content: parsed.content,
        updatedById: userId,
      },
      include: { updatedBy: { select: { id: true, name: true, image: true } } },
    });
  },

  async deleteNote(tripId, noteId, userId) {
    await requireTripAccess(tripId, "EDITOR");
    const res = await prisma.sharedNote.deleteMany({ where: { id: noteId, tripId } });
    if (res.count === 0) throw new NotFoundError("Shared note not found.");
    await recordAuditLog({
      tripId,
      userId,
      action: "SHARED_NOTE_DELETED",
      entityType: "SharedNote",
      entityId: noteId,
    });
    return { deleted: true };
  },

  async listNotes(tripId) {
    await requireTripAccess(tripId, "VIEWER");
    return prisma.sharedNote.findMany({
      where: { tripId },
      orderBy: { updatedAt: "desc" },
      include: { updatedBy: { select: { id: true, name: true, image: true } } },
    });
  },

  async updateMemberRole(tripId, memberId, actorUserId, rawInput) {
    const { trip } = await requireTripAccess(tripId, "OWNER");
    const { role } = memberRoleSchema.parse(rawInput);

    const member = await prisma.tripMember.findFirst({ where: { id: memberId, tripId } });
    if (!member) throw new NotFoundError("Trip member not found.");

    if (role === "OWNER") {
      if (member.userId === trip.ownerId) return { transferred: true };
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
        userId: actorUserId,
        action: "OWNERSHIP_TRANSFERRED",
        entityType: "Trip",
        entityId: tripId,
        details: { newOwnerId: member.userId },
      });
      await publishTripEvent(tripId, "collaboration.updated", { actorId: actorUserId });
      return { transferred: true };
    }

    if (member.userId === trip.ownerId) {
      throw new BadRequestError("Transfer ownership before downgrading the current owner.");
    }

    const updated = await prisma.tripMember.update({
      where: { id: member.id },
      data: { role },
    });

    await recordAuditLog({
      tripId,
      userId: actorUserId,
      action: "MEMBER_ROLE_CHANGED",
      entityType: "TripMember",
      entityId: member.id,
      details: { role },
    });
    await publishTripEvent(tripId, "collaboration.updated", { actorId: actorUserId });
    return { member: updated };
  },

  async removeMember(tripId, memberId, actorUserId) {
    const { trip } = await requireTripAccess(tripId, "OWNER");
    const member = await prisma.tripMember.findFirst({ where: { id: memberId, tripId } });
    if (!member) throw new NotFoundError("Trip member not found.");
    if (member.userId === trip.ownerId) {
      throw new BadRequestError("The trip owner cannot be removed.");
    }

    await prisma.tripMember.delete({ where: { id: member.id } });
    await recordAuditLog({
      tripId,
      userId: actorUserId,
      action: "MEMBER_REMOVED",
      entityType: "TripMember",
      entityId: member.id,
      details: { removedUserId: member.userId },
    });
    await publishTripEvent(tripId, "collaboration.updated", { actorId: actorUserId });
    return { removed: true };
  },

  async listPacking(tripId) {
    await requireTripAccess(tripId, "VIEWER");
    return prisma.packingItem.findMany({
      where: { tripId },
      orderBy: { createdAt: "asc" },
    });
  },

  async createPacking(tripId, userId, rawInput) {
    await requireTripAccess(tripId, "EDITOR");
    const parsed = packingCreateSchema.parse(rawInput);
    return prisma.packingItem.create({
      data: {
        tripId,
        label: parsed.label,
        category: parsed.category,
        priority: parsed.priority,
        quantity: parsed.quantity,
        notes: parsed.notes || null,
        assignedToId: parsed.assignedToId || null,
        createdById: userId,
      },
    });
  },

  async togglePacking(tripId, rawInput) {
    await requireTripAccess(tripId, "EDITOR");
    const parsed = packingUpdateSchema.parse(rawInput);
    const updated = await prisma.packingItem.updateMany({
      where: { id: parsed.id, tripId },
      data: { isPacked: parsed.isPacked },
    });
    if (updated.count === 0) throw new NotFoundError("Packing item not found.");
    return { updated: true };
  },

  async deletePacking(tripId, itemId) {
    await requireTripAccess(tripId, "EDITOR");
    if (!itemId) throw new BadRequestError("id is required");
    const res = await prisma.packingItem.deleteMany({ where: { id: itemId, tripId } });
    if (res.count === 0) throw new NotFoundError("Packing item not found.");
    return { deleted: true };
  },
};
