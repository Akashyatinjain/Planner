import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiSuccess, handleApiError } from "@/lib/api-response";

export async function GET(_request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "VIEWER");

    const versions = await prisma.itineraryVersion.findMany({
      where: { tripId },
      orderBy: { versionNumber: "desc" },
      take: 15,
      include: {
        createdBy: { select: { id: true, name: true } },
      },
    });

    return apiSuccess({ versions });
  } catch (error) {
    return handleApiError(error);
  }
}
