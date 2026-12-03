import { verifyOriginCsrf } from "@/server/security/csrf";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { publishTripEvent } from "@/lib/realtime";

const voteSchema = z.object({
  targetType: z.enum(["DESTINATION", "ACTIVITY"]),
  targetId: z.string().min(1),
  value: z.number().int().refine((v) => v === 1 || v === -1).default(1),
});

export async function POST(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const { tripId } = await params;
    const { user } = await requireTripAccess(tripId, "VIEWER");
    const body = await readJson(request);
    const data = voteSchema.parse(body);

    const existing = await prisma.vote.findUnique({
      where: {
        tripId_userId_targetType_targetId: {
          tripId,
          userId: user.id,
          targetType: data.targetType,
          targetId: data.targetId,
        },
      },
    });

    if (existing && existing.value === data.value) {
      await prisma.vote.delete({ where: { id: existing.id } });
    } else {
      await prisma.vote.upsert({
        where: {
          tripId_userId_targetType_targetId: {
            tripId,
            userId: user.id,
            targetType: data.targetType,
            targetId: data.targetId,
          },
        },
        update: { value: data.value },
        create: {
          tripId,
          userId: user.id,
          targetType: data.targetType,
          targetId: data.targetId,
          value: data.value,
        },
      });
    }

    const votes = await prisma.vote.findMany({ where: { tripId } });
    await publishTripEvent(tripId, "collaboration.updated", { actorId: user.id });

    return apiSuccess({ votes });
  } catch (error) {
    return handleApiError(error);
  }
}
