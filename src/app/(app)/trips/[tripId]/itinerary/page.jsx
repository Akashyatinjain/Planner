import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ItineraryWorkspace } from "@/components/itinerary/itinerary-workspace";

export const metadata = {
  title: "Trip Itinerary",
};

export default async function TripItineraryPage({ params }) {
  const user = await getCurrentUser();
  const { tripId } = await params;

  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      members: { where: { userId: user.id }, select: { role: true } },
      days: {
        orderBy: { dayNumber: "asc" },
        include: { activities: { orderBy: { sortOrder: "asc" } } },
      },
    },
  });

  if (!trip) notFound();

  const role =
    trip.ownerId === user.id ? "OWNER" : trip.members[0]?.role || "VIEWER";
  const canEdit = role === "OWNER" || role === "EDITOR";

  const serializedDays = trip.days.map((d) => ({
    ...d,
    estimatedCost: Number(d.estimatedCost),
    activities: d.activities.map((a) => ({
      ...a,
      estimatedCost: Number(a.estimatedCost),
    })),
  }));

  return (
    <ItineraryWorkspace
      trip={{
        id: trip.id,
        title: trip.title,
        originName: trip.originName,
        destinationName: trip.destinationName,
        destinationLat: trip.destinationLat,
        destinationLng: trip.destinationLng,
        startDate: trip.startDate,
        endDate: trip.endDate,
        currency: trip.currency,
        totalBudget: Number(trip.totalBudget),
        estimatedTotalCost: Number(trip.estimatedTotalCost),
      }}
      initialDays={serializedDays}
      canEdit={canEdit}
      currentUser={{
        id: user.id,
        name: user.name,
        image: user.image,
      }}
    />
  );
}
