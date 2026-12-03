"use client";

import { apiRequest } from "@/lib/api-client";
import { useEffect, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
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

export function TripsBrowser({ initial, currentUserId, initialSearch = "" }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState(initialSearch);
  const [query, setQuery] = useState(initialSearch);
  const [status, setStatus] = useState("ALL");
  const [sort, setSort] = useState("startDate");
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState("grid");
  const limit = initial.limit;

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const showInitial = query === initialSearch && page === 1 && status === "ALL" && sort === "startDate";
  const {
    data: result, error, isFetching, refetch,
  } = useQuery({
    queryKey: ["trip-list", currentUserId, query, status, sort, page, limit],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ q: query, status, sort, page, limit });
      const { data, meta } = await apiRequest(`/api/v1/trips?${params}`, { signal });
      return { items: data.items, ...meta.pagination };
    },
    initialData: showInitial ? { ...initial, totalPages: Math.ceil(initial.total / limit) } : undefined,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  });
  const trips = result?.items || [];

  async function handleDelete(tripId, title) {
    if (!window.confirm(`Delete "${title}"? This action cannot be undone.`)) return;
    try {
      await apiRequest(`/api/v1/trips/${tripId}`, { method: "DELETE" });
      if (trips.length === 1 && page > 1) setPage(page - 1);
      await queryClient.invalidateQueries({ queryKey: ["trip-list", currentUserId] });
      toast.success("Trip deleted.");
    } catch (error) {
      toast.error(error.message || "Failed to delete trip.");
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
            aria-label="Search trips"
            maxLength={100}
            placeholder="Search trips by name or destination..."
            className="pl-10"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
          <Select value={status} onValueChange={(value) => { setStatus(value); setPage(1); }}>
            <SelectTrigger className="w-full sm:w-40" aria-label="Trip status">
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
              <SelectItem value="ARCHIVED">Archived</SelectItem>
            </SelectContent>
          </Select>

          <Select value={sort} onValueChange={(value) => { setSort(value); setPage(1); }}>
            <SelectTrigger className="w-full sm:w-44" aria-label="Sort trips">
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

      {error ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4">
          <p className="text-sm">{error.message}</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button>
        </div>
      ) : isFetching && !trips.length ? (
        <p role="status" className="py-8 text-center text-sm text-muted-foreground">Loading trips?</p>
      ) : trips.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No matching trips found"
          description="Create a trip or try different search filters."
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
          {trips.map((trip) => (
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
          {trips.map((trip) => (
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
      {(result?.totalPages > 1 || page > 1) && (
        <nav aria-label="Trip pages" className="flex items-center justify-center gap-4">
          <Button variant="outline" disabled={page <= 1 || isFetching} onClick={() => setPage(page - 1)}>Previous</Button>
          <span aria-live="polite" className="text-sm text-muted-foreground">
            Page {page} of {Math.max(1, result?.totalPages || 1)}
          </span>
          <Button variant="outline" disabled={page >= (result?.totalPages || 1) || isFetching} onClick={() => setPage(page + 1)}>Next</Button>
        </nav>
      )}
    </div>
  );
}
