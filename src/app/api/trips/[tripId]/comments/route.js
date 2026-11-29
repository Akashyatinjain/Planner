import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { publishTripEvent } from "@/lib/realtime";

const commentSchema = z.object({
  content: z.string().trim().min(1, "Comment cannot be empty").max(1500),
  activityId: z.string().nullable().optional(),
});

export async function GET(_request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "VIEWER");

    const comments = await prisma.comment.findMany({
      where: { tripId },
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, name: true, image: true } },
        activity: { select: { id: true, title: true } },
      },
    });

    return apiSuccess({ comments });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request, { params }) {
  try {
    const { tripId } = await params;
    const { user } = await requireTripAccess(tripId, "VIEWER");
    const body = await readJson(request);
    const data = commentSchema.parse(body);

    if (data.activityId != null) {
      const activity = await prisma.activity.findUnique({
        where: { id: data.activityId, tripId },
        select: { id: true },
      });
      if (!activity) return apiError("Activity not found for this trip.", 404);
    }

    const comment = await prisma.comment.create({
      data: {
        tripId,
        userId: user.id,
        content: data.content,
        activityId: data.activityId || null,
      },
      include: {
        user: { select: { id: true, name: true, image: true } },
        activity: { select: { id: true, title: true } },
      },
    });

    await publishTripEvent(tripId, "collaboration.updated", { actorId: user.id });

    return apiSuccess({ comment }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
