"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Loader2, Route, Sparkles, Car, Footprints, Bike, Info } from "lucide-react";
import { LazyTripMap } from "@/components/maps/lazy-trip-map";
import { WeatherWidget } from "@/components/weather/weather-widget";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DAY_ROUTE_COLORS } from "@/lib/constants";

export function RouteOptimizerPanel({ trip, days, canEdit }) {
  const router = useRouter();
  const [selectedDay, setSelectedDay] = useState(
    days[0] ? String(days[0].dayNumber) : "ALL"
  );
  const [mode, setMode] = useState("DRIVING");
  const [optimizing, setOptimizing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [preview, setPreview] = useState(null);

  const selectedDayObj =
    selectedDay !== "ALL"
      ? days.find((d) => String(d.dayNumber) === selectedDay)
      : null;

  async function runOptimization(apply = false) {
    if (!selectedDayObj) {
      toast.info("Select a specific day to run route optimization.");
      return;
    }

    if (apply) setApplying(true);
    else setOptimizing(true);

    try {
      const res = await fetch(`/api/trips/${trip.id}/optimize-route`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dayId: selectedDayObj.id,
          mode,
          apply,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Optimization failed.");
        return;
      }

      setPreview(json.data);
      if (apply) {
        toast.success("Optimized route saved to your itinerary!");
        setPreview(null);
        router.refresh();
      } else {
        toast.success("Route comparison calculated.");
      }
    } finally {
      setOptimizing(false);
      setApplying(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-3.5 shadow-soft sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              <Select value={selectedDay} onValueChange={(v) => { setSelectedDay(v); setPreview(null); }}>
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue placeholder="Filter by day" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Days</SelectItem>
                  {days.map((d) => (
                    <SelectItem key={d.id} value={String(d.dayNumber)}>
                      Day {d.dayNumber}: {d.title.slice(0, 22)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="grid grid-cols-3 rounded-xl border border-border p-1 sm:flex">
                {[
                  { id: "DRIVING", label: "Drive", icon: Car },
                  { id: "WALKING", label: "Walk", icon: Footprints },
                  { id: "CYCLING", label: "Cycle", icon: Bike },
                ].map((m) => {
                  const Icon = m.icon;
                  return (
                    <Button
                      key={m.id}
                      type="button"
                      size="sm"
                      variant={mode === m.id ? "default" : "ghost"}
                      onClick={() => setMode(m.id)}
                      className="gap-1.5"
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {m.label}
                    </Button>
                  );
                })}
              </div>
            </div>

            {canEdit && selectedDayObj && (
              <Button
                type="button"
                onClick={() => runOptimization(false)}
                disabled={optimizing}
                className="w-full gap-2 sm:w-auto"
              >
                {optimizing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Optimize Day {selectedDayObj.dayNumber} Route
              </Button>
            )}
          </div>

          <LazyTripMap
            destinationLat={trip.destinationLat}
            destinationLng={trip.destinationLng}
            destinationName={trip.destinationName}
            days={days}
            selectedDayNumber={selectedDay === "ALL" ? null : Number(selectedDay)}
            heightClass="h-[340px] sm:h-[440px] lg:h-[540px]"
          />

          <div className="flex flex-wrap gap-2">
            {days.map((d) => (
              <Badge key={d.id} variant="outline" className="gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor:
                      DAY_ROUTE_COLORS[(d.dayNumber - 1) % DAY_ROUTE_COLORS.length],
                  }}
                />
                Day {d.dayNumber} ({d.routeDistanceKm || 0} km)
              </Badge>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Route className="h-5 w-5 text-primary" />
                Route Optimization Engine
              </CardTitle>
              <CardDescription>
                Uses Nearest Neighbor + 2-opt heuristic while keeping locked activities fixed in
                position.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {preview ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl border border-border p-3">
                      <div className="text-muted-foreground">Original Distance</div>
                      <div className="mt-1 font-display text-lg font-semibold">
                        {preview.originalDistanceKm} km
                      </div>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/40">
                      <div className="text-muted-foreground">Optimized Distance</div>
                      <div className="mt-1 font-display text-lg font-bold text-primary">
                        {preview.optimizedDistanceKm} km
                      </div>
                    </div>
                    <div className="rounded-xl border border-border p-3">
                      <div className="text-muted-foreground">Original Travel Time</div>
                      <div className="mt-1 font-display text-lg font-semibold">
                        {preview.originalDurationMin} min
                      </div>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/40">
                      <div className="text-muted-foreground">Optimized Time</div>
                      <div className="mt-1 font-display text-lg font-bold text-primary">
                        {preview.optimizedDurationMin} min
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-muted/60 p-3 text-xs space-y-1">
                    <div className="font-semibold text-foreground">
                      Calculated Savings: {preview.distanceSavedKm} km • {preview.timeSavedMin} mins
                    </div>
                    <p className="flex items-start gap-1.5 text-muted-foreground">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {preview.disclaimer}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      type="button"
                      onClick={() => runOptimization(true)}
                      disabled={applying}
                      className="flex-1 gap-1.5"
                    >
                      {applying ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4" />
                      )}
                      Approve &amp; Save
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setPreview(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Select a specific day and travel mode, then click{" "}
                  <strong>Optimize Route</strong> to preview distance and travel-time improvements
                  before committing changes.
                </p>
              )}
            </CardContent>
          </Card>

          <WeatherWidget tripId={trip.id} />
        </div>
      </div>
    </div>
  );
}
