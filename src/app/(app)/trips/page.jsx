import Link from "next/link";
import { redirect } from "next/navigation";
import { PlusCircle } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { TripsBrowser } from "@/components/trips/trips-browser";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My Trips",
};

export default async function TripsPage({ searchParams }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const sp = await searchParams;

  const trips = await prisma.trip.findMany({
    where: {
      OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }],
    },
    orderBy: { startDate: "asc" },
    include: {
      members: {
        include: {
          user: { select: { id: true, name: true, image: true } },
        },
      },
      expenses: {
        select: { convertedAmount: true },
      },
    },
  });

  const normalized = trips.map((t) => ({
    ...t,
    totalBudget: Number(t.totalBudget),
    estimatedTotalCost: Number(t.estimatedTotalCost),
    actualSpent: t.expenses.reduce((acc, e) => acc + Number(e.convertedAmount), 0),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">My Trips</h1>
          <p className="text-sm text-muted-foreground">
            Browse, filter, and manage all trips you own or collaborate on.
          </p>
        </div>
        <Button asChild className="w-fit gap-2">
          <Link href="/trips/new">
            <PlusCircle className="h-4 w-4" />
            Create New Trip
          </Link>
        </Button>
      </div>

      <TripsBrowser
        initialTrips={normalized}
        currentUserId={user.id}
        initialSearch={sp?.q || ""}
      />
    </div>
  );
}
