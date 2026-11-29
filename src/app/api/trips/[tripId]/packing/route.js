import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";

const createPackingSchema = z.object({
  label: z.string().trim().min(1).max(160),
  category: z.string().max(60).default("Essentials"),
});

const patchPackingSchema = z.object({
  id: z.string().min(1),
  isPacked: z.boolean(),
});

export async function GET(_request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "VIEWER");

    const items = await prisma.packingItem.findMany({
      where: { tripId },
      orderBy: { createdAt: "asc" },
    });
    return apiSuccess({ items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request, { params }) {
  try {
    const { tripId } = await params;
    const { user } = await requireTripAccess(tripId, "EDITOR");
    const body = await readJson(request);
    const data = createPackingSchema.parse(body);

    const item = await prisma.packingItem.create({
      data: {
        tripId,
        label: data.label,
        category: data.category,
        createdById: user.id,
      },
    });
    return apiSuccess({ item }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "EDITOR");
    const body = await readJson(request);
    const data = patchPackingSchema.parse(body);

    const updated = await prisma.packingItem.updateMany({
      where: { id: data.id, tripId },
      data: { isPacked: data.isPacked },
    });
    if (updated.count === 0) return apiError("Packing item not found.", 404);
    return apiSuccess({ updated: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "EDITOR");
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return apiError("id is required", 400);

    await prisma.packingItem.deleteMany({ where: { id, tripId } });
    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
