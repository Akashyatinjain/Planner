import { verifyOriginCsrf } from "@/server/security/csrf";
import { prisma } from "@/lib/db";
import { requireAuth, requireTripAccess } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { assistantService } from "@/server/services/assistant.service";
import { assistantRepository } from "@/server/repositories/assistant.repository";

export async function GET(request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const tripId = searchParams.get("tripId") || null;

    if (tripId) {
      await requireTripAccess(tripId, "VIEWER");
    }

    const conversations = await assistantService.listConversations(user.id, tripId);
    const active = conversations[0];
    if (!active) {
      return apiSuccess({ conversationId: null, messages: [] });
    }
    const detail = await assistantService.getConversation(user.id, active.id);
    return apiSuccess({
      conversationId: detail.id,
      messages: detail.messages,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const body = await readJson(request);
    const result = await assistantService.chat({ user, rawInput: body });
    return apiSuccess(result, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const tripId = searchParams.get("tripId") || null;

    const conversations = await assistantRepository.listConversations(user.id, tripId);
    for (const conv of conversations) {
      await prisma.conversation.deleteMany({ where: { id: conv.id, userId: user.id } });
    }
    return apiSuccess({ cleared: true });
  } catch (error) {
    return handleApiError(error);
  }
}
