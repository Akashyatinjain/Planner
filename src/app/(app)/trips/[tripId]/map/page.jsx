import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { RouteOptimizerPanel } from "@/components/maps/route-optimizer-panel";

export const metadata = {
  title: "Map & Route Optimization",
};

export default async function TripMapPage({ params }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { tripId } = await params;

  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    select: {
      id: true,
      ownerId: true,
      destinationName: true,
      destinationLat: true,
      destinationLng: true,
      members: { where: { userId: user.id }, select: { role: true } },
      days: {
        orderBy: { dayNumber: "asc" },
        select: {
          id: true,
          dayNumber: true,
          title: true,
          routeDistanceKm: true,
          routePolyline: true,
          activities: {
            where: { latitude: { not: null }, longitude: { not: null } },
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              title: true,
              locationName: true,
              latitude: true,
              longitude: true,
              startTime: true,
              endTime: true,
              distanceFromPrevKm: true,
              travelTimeFromPrevMin: true,
            },
          },
        },
      },
    },
  });

  if (!trip) notFound();

  const role = trip.ownerId === user.id ? "OWNER" : trip.members[0]?.role;
  if (!role) redirect("/trips");
  const canEdit = role === "OWNER" || role === "EDITOR";

  return (
    <RouteOptimizerPanel
      trip={{
        id: trip.id,
        destinationName: trip.destinationName,
        destinationLat: trip.destinationLat,
        destinationLng: trip.destinationLng,
      }}
      days={trip.days}
      canEdit={canEdit}
    />
  );
}
