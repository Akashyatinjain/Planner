import { NextResponse } from "next/server";
import ical from "ical-generator";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { handleApiError } from "@/lib/api-response";

export async function GET(_request, { params }) {
  try {
    const { tripId } = await params;
    await requireTripAccess(tripId, "VIEWER");

    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        days: {
          orderBy: { dayNumber: "asc" },
          include: { activities: { orderBy: { sortOrder: "asc" } } },
        },
      },
    });

    const calendar = ical({
      name: `${trip.title} — TripCraft AI`,
      prodId: "//TripCraft AI//Itinerary//EN",
    });

    for (const day of trip.days) {
      const baseDate = new Date(day.date);
      for (const act of day.activities) {
        const start = new Date(baseDate);
        const [sh, sm] = (act.startTime || "09:00").split(":").map(Number);
        start.setHours(sh || 9, sm || 0, 0, 0);

        const end = new Date(start);
        end.setMinutes(end.getMinutes() + (act.durationMinutes || 60));

        calendar.createEvent({
          start,
          end,
          summary: act.title,
          description: act.description || act.notes || "",
          location: act.locationName,
        });
      }
    }

    return new NextResponse(calendar.toString(), {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="tripcraft-${tripId}.ics"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
