import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";

const noteSchema = z.object({
  title: z.string().trim().min(1).max(160),
  content: z.string().max(4000),
});

export async function GET(_request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "VIEWER");

    const notes = await prisma.sharedNote.findMany({
      where: { tripId },
      orderBy: { updatedAt: "desc" },
      include: { updatedBy: { select: { id: true, name: true } } },
    });
    return apiSuccess({ notes });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request, { params }) {
  try {
    const { tripId } = await params;
    const { user } = await requireTripAccess(tripId, "EDITOR");
    const body = await readJson(request);
    const data = noteSchema.parse(body);

    const note = await prisma.sharedNote.create({
      data: {
        tripId,
        title: data.title,
        content: data.content,
        updatedById: user.id,
      },
      include: { updatedBy: { select: { id: true, name: true } } },
    });

    return apiSuccess({ note }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
