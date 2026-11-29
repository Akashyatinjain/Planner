import crypto from "crypto";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";

export async function POST(request, { params }) {
  try {
    const { tripId } = await params;
    const { trip } = await requireTripAccess(tripId, "EDITOR");
    const body = await readJson(request, { optional: true });
    const enabled = Boolean(body.enabled);
    const rotate = Boolean(body.rotate);

    const shareToken =
      enabled && (rotate || !trip.shareToken)
        ? crypto.randomBytes(18).toString("hex")
        : enabled
          ? trip.shareToken
          : null;

    const updated = await prisma.trip.update({
      where: { id: tripId },
      data: {
        shareEnabled: enabled,
        shareToken,
      },
      select: { shareEnabled: true, shareToken: true },
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
