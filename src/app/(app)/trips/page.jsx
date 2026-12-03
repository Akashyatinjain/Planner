import Link from "next/link";
import { redirect } from "next/navigation";
import { PlusCircle } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { tripService } from "@/server/services/trip.service";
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

  const initialSearch = typeof sp?.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const initial = await tripService.listTrips(user.id, { q: initialSearch });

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
        initial={initial}
        currentUserId={user.id}
        initialSearch={initialSearch}
      />
    </div>
  );
}
