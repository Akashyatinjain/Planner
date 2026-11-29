import { prisma } from "@/lib/db";
import { ConflictError } from "@/lib/errors";

export const assistantRepository = {
  async listConversations(userId, tripId = null) {
    return prisma.conversation.findMany({
      where: {
        userId,
        ...(tripId ? { tripId } : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: 30,
      include: {
        trip: { select: { id: true, title: true, destinationName: true } },
        _count: { select: { messages: true } },
      },
    });
  },

  async getConversationById(id, userId) {
    return prisma.conversation.findFirst({
      where: { id, userId },
      include: {
        trip: { select: { id: true, title: true, destinationName: true, version: true } },
        messages: { orderBy: { createdAt: "asc" } },
      },
    });
  },

  async getOrCreateConversation({ conversationId, userId, tripId = null, title }) {
    if (conversationId) {
      const existing = await prisma.conversation.findFirst({
        where: { id: conversationId, userId },
      });
      if (existing) return existing;
    }

    if (tripId) {
      const latestForTrip = await prisma.conversation.findFirst({
        where: { userId, tripId },
        orderBy: { updatedAt: "desc" },
      });
      if (latestForTrip) return latestForTrip;
    }

    return prisma.conversation.create({
      data: {
        userId,
        tripId,
        title: title || "Travel Assistant Chat",
      },
    });
  },

  async appendMessage({
    conversationId,
    role,
    content,
    toolCalls = null,
    proposalJson = null,
    proposalStatus = null,
    expectedTripVersion = null,
  }) {
    return prisma.$transaction(async (tx) => {
      const message = await tx.message.create({
        data: {
          conversationId,
          role,
          content,
          toolCalls,
          proposalJson,
          proposalStatus,
          expectedTripVersion,
        },
      });
      await tx.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      });
      return message;
    });
  },

  async claimProposalTx(tx, messageId, nextStatus = "APPLIED") {
    const claimed = await tx.message.updateMany({
      where: {
        id: messageId,
        proposalStatus: "PENDING",
      },
      data: {
        proposalStatus: nextStatus,
        ...(nextStatus === "APPLIED" ? { appliedAt: new Date() } : {}),
      },
    });

    if (claimed.count === 0) {
      throw new ConflictError("This assistant proposal has already been processed or expired.");
    }
  },
};
