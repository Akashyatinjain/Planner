import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normalizeBigInt } from "@/server/repositories/base";
import { ItineraryWorkspace } from "@/components/itinerary/itinerary-workspace";
import { calculateDeterministicTripBudget } from "@/server/planner/budget-calculator";

export const metadata = {
  title: "Trip Itinerary",
};

export default async function TripItineraryPage({ params }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { tripId } = await params;

  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      members: { where: { userId: user.id }, select: { role: true } },
      days: {
        orderBy: { dayNumber: "asc" },
        include: { activities: { orderBy: { sortOrder: "asc" } } },
      },
      accommodations: {
        orderBy: { checkInDate: "asc" },
      },
      transportSegments: true,
    },
  });

  if (!trip) notFound();

  const role =
    trip.ownerId === user.id ? "OWNER" : trip.members[0]?.role || null;
  if (!role) redirect("/trips");

  const canEdit = role === "OWNER" || role === "EDITOR";
  const planningNotes = Array.isArray(trip.warnings)
    ? trip.warnings
    : [];

  const serializedDays = trip.days.map((d) => ({
    ...d,
    estimatedCost: Number(d.estimatedCost),
    activities: d.activities.map((a) => ({
      ...a,
      estimatedCost: Number(a.estimatedCost),
      estimatedCostMinor: normalizeBigInt(a.estimatedCostMinor),
    })),
  }));

  const serializedStays = trip.accommodations.map((s) => ({
    ...s,
    nightlyRateMinor: normalizeBigInt(s.nightlyRateMinor),
    totalCostMinor: normalizeBigInt(s.totalCostMinor),
  }));

  const serializedTransport = trip.transportSegments.map((seg) => ({
    ...seg,
    estimatedFareMinor: normalizeBigInt(seg.estimatedFareMinor),
  }));

  return (
    <ItineraryWorkspace
      trip={{
        id: trip.id,
        version: trip.version,
        title: trip.title,
        originName: trip.originName,
        originLocationType: trip.originLocationType || "HOME",
        returnLocationName: trip.returnLocationName || "",
        destinationName: trip.destinationName,
        destinationLat: trip.destinationLat,
        destinationLng: trip.destinationLng,
        startDate: trip.startDate,
        endDate: trip.endDate,
        localStartDate: trip.localStartDate,
        localEndDate: trip.localEndDate,
        originDepartureTime: trip.originDepartureTime || "",
        arrivalDate: trip.arrivalDate || "",
        arrivalTime: trip.arrivalTime || "",
        timezone: trip.timezone,
        isRoundTrip: trip.isRoundTrip,
        departureTime: trip.departureTime || "",
        requiredReturnDate: trip.requiredReturnDate
          ? new Date(trip.requiredReturnDate).toISOString().slice(0, 10)
          : "",
        requiredReturnTime: trip.requiredReturnTime || "",
        preferredWakeTime: trip.preferredWakeTime || "08:00",
        preferredEndTime: trip.preferredEndTime || "21:30",
        transportModes: trip.transportModes || [],
        currency: trip.currency,
        totalBudget: Number(trip.totalBudget),
        estimatedTotalCost: Number(trip.estimatedTotalCost),
        assumptions: Array.isArray(trip.assumptions) ? trip.assumptions : [],
      }}
      initialDays={serializedDays}
      budgetSummary={
        trip.days.length
          ? calculateDeterministicTripBudget({
              trip,
              days: trip.days,
              accommodations: trip.accommodations,
              transportSegments: trip.transportSegments,
            })
          : null
      }
      planningNotes={planningNotes}
      accommodations={serializedStays}
      transportSegments={serializedTransport}
      canEdit={canEdit}
      realtimeEnabled={Boolean(process.env.ABLY_API_KEY)}
      currentUser={{
        id: user.id,
        name: user.name,
        image: user.image,
      }}
    />
  );
}
