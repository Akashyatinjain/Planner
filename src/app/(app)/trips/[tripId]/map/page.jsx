import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { RouteOptimizerPanel } from "@/components/maps/route-optimizer-panel";

export const metadata = {
  title: "Map & Route Optimization",
};

export default async function TripMapPage({ params }) {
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
    <RouteOptimizerPanel
      trip={{
        id: trip.id,
        destinationName: trip.destinationName,
        destinationLat: trip.destinationLat,
        destinationLng: trip.destinationLng,
      }}
      days={serializedDays}
      canEdit={canEdit}
    />
  );
}
