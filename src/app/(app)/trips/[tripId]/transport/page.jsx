import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normalizeBigInt } from "@/server/repositories/base";
import { TransportWorkspace } from "@/features/trips/components/transport-workspace";

export const metadata = {
  title: "Trip Transport",
};

export default async function TripTransportPage({ params }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { tripId } = await params;

  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      members: { where: { userId: user.id }, select: { role: true } },
      transportSegments: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!trip) notFound();

  const role =
    trip.ownerId === user.id ? "OWNER" : trip.members[0]?.role || null;
  if (!role) redirect("/trips");

  const segments = trip.transportSegments.map((seg) => ({
    ...seg,
    estimatedFareMinor: normalizeBigInt(seg.estimatedFareMinor),
    estimatedFare: normalizeBigInt(seg.estimatedFareMinor) / 100,
  }));

  return (
    <TransportWorkspace
      trip={{
        id: trip.id,
        originName: trip.originName,
        destinationName: trip.destinationName,
        startDate: trip.startDate,
        adultsCount: trip.adultsCount,
        childrenCount: trip.childrenCount,
        currency: trip.currency,
      }}
      initialSegments={segments}
      canEdit={role === "OWNER" || role === "EDITOR"}
    />
  );
}
