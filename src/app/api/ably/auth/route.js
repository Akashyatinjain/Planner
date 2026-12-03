import { getAblyRestClient } from "@/lib/realtime";
import { requireAuth } from "@/lib/authorization";
import { prisma } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/api-response";
import { NextResponse } from "next/server";

export async function GET(request) {
  try {
    const user = await requireAuth();
    if (!process.env.ABLY_API_KEY) {
      return apiError("ABLY_API_KEY is not configured.", 503);
    }

    const { searchParams } = new URL(request.url);
    const tripId = searchParams.get("tripId");

    // Verify user belongs to requested trip before issuing channel capability
    const capability = {};
    if (tripId) {
      const trip = await prisma.trip.findFirst({
        where: {
          id: tripId,
          OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }],
        },
        select: { id: true },
      });
      if (!trip) {
        return apiError("Unauthorized for requested trip channel.", 403);
      }
      capability[`trip:${tripId}`] = ["subscribe", "presence"];
    } else {
      capability[`user:${user.id}`] = ["subscribe"];
    }

    const rest = getAblyRestClient();
    const tokenRequest = await rest.auth.createTokenRequest({
      clientId: user.id,
      capability: JSON.stringify(capability),
    });

    return NextResponse.json(tokenRequest, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
