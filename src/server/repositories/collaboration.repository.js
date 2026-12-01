import { prisma } from "@/lib/db";
import { ConflictError } from "@/lib/errors";

export const collaborationRepository = {
  async listMembers(tripId) {
    return prisma.tripMember.findMany({
      where: { tripId },
      include: {
        user: { select: { id: true, name: true, email: true, image: true } },
      },
      orderBy: { joinedAt: "asc" },
    });
  },

  async findInvitationByTokenOrHash(rawToken, tokenHash) {
    return prisma.tripInvitation.findFirst({
      where: {
        OR: [{ tokenHash }, { token: rawToken, tokenHash: null }],
      },
      include: {
        trip: {
          select: {
            id: true,
            title: true,
            destinationName: true,
            startDate: true,
            endDate: true,
            ownerId: true,
          },
        },
        invitedBy: { select: { id: true, name: true, email: true } },
      },
    });
  },

  async updateSharedNoteOptimistic(noteId, tripId, expectedVersion, data, updatedById) {
    const res = await prisma.sharedNote.updateMany({
      where: {
        id: noteId,
        tripId,
        ...(expectedVersion !== undefined ? { version: Number(expectedVersion) } : {}),
      },
      data: {
        ...data,
        updatedById,
        version: { increment: 1 },
      },
    });

    if (res.count === 0) {
      throw new ConflictError("Note was modified by another collaborator. Refresh and retry.");
    }

    return prisma.sharedNote.findUnique({
      where: { id: noteId },
      include: { updatedBy: { select: { id: true, name: true, image: true } } },
    });
  },
};
