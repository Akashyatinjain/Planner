import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { TripSettingsForm } from "@/components/trips/trip-settings-form";

export const metadata = {
  title: "Trip Settings",
};

export default async function TripSettingsPage({ params }) {
  const user = await getCurrentUser();
  const { tripId } = await params;

  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      members: {
        where: { userId: user.id },
        select: { role: true },
      },
    },
  });

  if (!trip) notFound();

  const role =
    trip.ownerId === user.id
      ? "OWNER"
      : trip.members[0]?.role || (user.role === "ADMIN" ? "VIEWER" : "VIEWER");

  return (
    <TripSettingsForm
      trip={{
        ...trip,
        totalBudget: Number(trip.totalBudget),
        estimatedTotalCost: Number(trip.estimatedTotalCost),
      }}
      role={role}
    />
  );
}
