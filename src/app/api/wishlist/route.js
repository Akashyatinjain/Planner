import { verifyOriginCsrf } from "@/server/security/csrf";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";

const wishlistSchema = z.object({
  destinationId: z.string().min(1),
  category: z.string().max(60).optional(),
  notes: z.string().max(400).optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const items = await prisma.wishlistItem.findMany({
      where: { userId: user.id },
      include: { destination: true },
      orderBy: { createdAt: "desc" },
    });
    return apiSuccess({
      items: items.map((i) => ({
        ...i,
        destination: {
          ...i.destination,
          avgDailyCostLow: Number(i.destination.avgDailyCostLow),
          avgDailyCostMid: Number(i.destination.avgDailyCostMid),
          avgDailyCostHigh: Number(i.destination.avgDailyCostHigh),
        },
      })),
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
    const { destinationId, category, notes } = wishlistSchema.parse(body);

    const dest = await prisma.destination.findUnique({
      where: { id: destinationId },
      select: { id: true },
    });
    if (!dest) {
      return apiError("Destination does not exist in catalog.", 404);
    }

    const item = await prisma.wishlistItem.upsert({
      where: {
        userId_destinationId: {
          userId: user.id,
          destinationId,
        },
      },
      update: {
        ...(category ? { category } : {}),
        ...(notes !== undefined ? { notes } : {}),
      },
      create: {
        userId: user.id,
        destinationId,
        category: category || "General",
        notes: notes || null,
      },
      include: { destination: true },
    });

    return apiSuccess({ item }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const destinationId = searchParams.get("destinationId");
    if (!destinationId) {
      return apiError("destinationId query parameter is required.", 400);
    }

    await prisma.wishlistItem.deleteMany({
      where: {
        userId: user.id,
        destinationId,
      },
    });

    return apiSuccess({ removed: true });
  } catch (error) {
    return handleApiError(error);
  }
}
