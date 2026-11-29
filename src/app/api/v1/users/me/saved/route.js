import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/authorization";
import { verifyOriginCsrf } from "@/server/security/csrf";
import { apiV1Success, handleV1ApiError, readV1Json, resolveRequestId } from "@/lib/response";

const savePlaceSchema = z.object({
  destinationId: z.string().optional(),
  placeReferenceId: z.string().optional(),
  title: z.string().trim().min(1).max(150).optional(),
  category: z.string().trim().max(50).optional().default("General"),
  notes: z.string().trim().max(500).optional(),
});

export async function GET(request) {
  const requestId = resolveRequestId(request);
  try {
    const user = await requireAuth();
    const [wishlistItems, savedPlaces] = await Promise.all([
      prisma.wishlistItem.findMany({
        where: { userId: user.id },
        include: { destination: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.savedPlace.findMany({
        where: { userId: user.id },
        include: { destination: true, placeReference: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return apiV1Success(
      {
        wishlistItems,
        savedPlaces,
      },
      { requestId }
    );
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/users/me/saved" });
  }
}

export async function POST(request) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const body = await readV1Json(request);
    const input = savePlaceSchema.parse(body);

    const title = input.title || "Saved Destination";
    const saved = await prisma.$transaction(async (tx) => {
      if (input.destinationId) {
        await tx.wishlistItem.upsert({
          where: { userId_destinationId: { userId: user.id, destinationId: input.destinationId } },
          update: { category: input.category, notes: input.notes },
          create: {
            userId: user.id,
            destinationId: input.destinationId,
            category: input.category,
            notes: input.notes,
          },
        });
      }
      return tx.savedPlace.create({
        data: {
          userId: user.id,
          destinationId: input.destinationId || null,
          placeReferenceId: input.placeReferenceId || null,
          title,
          category: input.category,
          notes: input.notes || null,
        },
      });
    });

    return apiV1Success({ saved }, { status: 201, requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "POST /api/v1/users/me/saved" });
  }
}

export async function DELETE(request) {
  const requestId = resolveRequestId(request);
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const destinationId = searchParams.get("destinationId");

    if (id) {
      await prisma.savedPlace.deleteMany({ where: { id, userId: user.id } });
    }
    if (destinationId) {
      await prisma.$transaction([
        prisma.wishlistItem.deleteMany({ where: { userId: user.id, destinationId } }),
        prisma.savedPlace.deleteMany({ where: { userId: user.id, destinationId } }),
      ]);
    }
    return apiV1Success({ deleted: true }, { requestId });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "DELETE /api/v1/users/me/saved" });
  }
}
