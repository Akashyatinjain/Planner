import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normalizeBigInt } from "@/server/repositories/base";
import { StaysWorkspace } from "@/features/trips/components/stays-workspace";

export const metadata = {
  title: "Trip Stays",
};

export default async function TripStaysPage({ params }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { tripId } = await params;

  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      members: { where: { userId: user.id }, select: { role: true } },
      accommodations: { orderBy: { checkInDate: "asc" } },
    },
  });
  if (!trip) notFound();

  const role =
    trip.ownerId === user.id ? "OWNER" : trip.members[0]?.role || null;
  if (!role) redirect("/trips");

  const stays = trip.accommodations.map((s) => ({
    ...s,
    nightlyRateMinor: normalizeBigInt(s.nightlyRateMinor),
    totalCostMinor: normalizeBigInt(s.totalCostMinor),
    nightlyRate: normalizeBigInt(s.nightlyRateMinor) / 100,
    totalCost: normalizeBigInt(s.totalCostMinor) / 100,
  }));

  return (
    <StaysWorkspace
      trip={{
        id: trip.id,
        destinationName: trip.destinationName,
        startDate: trip.startDate,
        endDate: trip.endDate,
        adultsCount: trip.adultsCount,
        travelStyle: trip.travelStyle,
        currency: trip.currency,
      }}
      initialStays={stays}
      canEdit={role === "OWNER" || role === "EDITOR"}
    />
  );
}
