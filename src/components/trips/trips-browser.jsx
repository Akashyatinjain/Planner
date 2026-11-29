"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LayoutGrid, List, PlusCircle, Search, Briefcase } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TripCard } from "@/components/dashboard/trip-card";
import { EmptyState } from "@/components/empty-state";

export function TripsBrowser({ initialTrips, currentUserId, initialSearch = "" }) {
  const router = useRouter();
  const [trips, setTrips] = useState(initialTrips);
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState("ALL");
  const [sort, setSort] = useState("startDate");
  const [viewMode, setViewMode] = useState("grid");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trips
      .filter((t) => {
        if (status !== "ALL" && t.status !== status) return false;
        if (q) {
          const hay = `${t.title} ${t.destinationName} ${t.originName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sort === "budget") return Number(b.totalBudget) - Number(a.totalBudget);
        if (sort === "updated") return new Date(b.updatedAt) - new Date(a.updatedAt);
        return new Date(a.startDate) - new Date(b.startDate);
      });
  }, [trips, search, status, sort]);

  async function handleDelete(tripId, title) {
    if (!window.confirm(`Delete "${title}"? This action cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/trips/${tripId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not delete trip.");
        return;
      }
      setTrips((prev) => prev.filter((t) => t.id !== tripId));
      toast.success("Trip deleted.");
      router.refresh();
    } catch {
      toast.error("Failed to delete trip.");
    }
  }

  return (
    <div className="space-y-6">
      {/* Toolbar — stacked cleanly on mobile, inline on desktop */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-3.5 shadow-soft sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search trips by name or destination..."
            className="pl-10"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-full sm:w-40">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="DRAFT">Draft</SelectItem>
              <SelectItem value="PLANNING">Planning</SelectItem>
              <SelectItem value="UPCOMING">Upcoming</SelectItem>
              <SelectItem value="ACTIVE">Active</SelectItem>
              <SelectItem value="COMPLETED">Completed</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
            </SelectContent>
          </Select>

          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="startDate">Departure Date</SelectItem>
              <SelectItem value="updated">Recently Updated</SelectItem>
              <SelectItem value="budget">Highest Budget</SelectItem>
            </SelectContent>
          </Select>

          <div className="col-span-2 flex items-center justify-end gap-1 rounded-xl border border-border p-1 sm:col-span-1">
            <Button
              type="button"
              variant={viewMode === "grid" ? "default" : "ghost"}
              size="sm"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              className="flex-1 sm:flex-none"
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant={viewMode === "list" ? "default" : "ghost"}
              size="sm"
              onClick={() => setViewMode("list")}
              aria-label="List view"
              className="flex-1 sm:flex-none"
            >
              <List className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No matching trips found"
          description="Create a new trip using our 8-step planner or adjust your search filters."
          action={
            <Button asChild className="gap-2">
              <Link href="/trips/new">
                <PlusCircle className="h-4 w-4" />
                Create Trip
              </Link>
            </Button>
          }
        />
      ) : viewMode === "list" ? (
        <div className="space-y-3">
          {filtered.map((trip) => (
            <TripCard
              key={trip.id}
              trip={trip}
              currentUserId={currentUserId}
              onDelete={handleDelete}
              viewMode="list"
            />
          ))}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((trip) => (
            <TripCard
              key={trip.id}
              trip={trip}
              currentUserId={currentUserId}
              onDelete={handleDelete}
              viewMode="grid"
            />
          ))}
        </div>
      )}
    </div>
  );
}
