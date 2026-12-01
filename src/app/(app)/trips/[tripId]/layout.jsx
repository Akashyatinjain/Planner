import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { TripWorkspaceNav } from "@/components/trips/trip-workspace-nav";
import { DestinationThemeProvider } from "@/components/heritage/destination-theme-provider";

export const dynamic = "force-dynamic";

export default async function TripWorkspaceLayout({ children, params }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { tripId } = await params;

  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    select: {
      id: true,
      ownerId: true,
      title: true,
      status: true,
      originName: true,
      destinationName: true,
      startDate: true,
      endDate: true,
      durationDays: true,
      members: {
        where: { userId: user.id },
        select: { role: true },
      },
    },
  });

  if (!trip) notFound();

  let role = null;
  if (trip.ownerId === user.id) role = "OWNER";
  else if (trip.members.length > 0) role = trip.members[0].role;

  if (!role) redirect("/trips");

  return (
    <DestinationThemeProvider destination={trip.destinationName}>
      <TripWorkspaceNav
        trip={{
          id: trip.id,
          title: trip.title,
          status: trip.status,
          originName: trip.originName,
          destinationName: trip.destinationName,
          startDate: trip.startDate,
          endDate: trip.endDate,
          durationDays: trip.durationDays,
        }}
        role={role}
      />
      {children}
    </DestinationThemeProvider>
  );
}
