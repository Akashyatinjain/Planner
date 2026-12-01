"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CountdownCard({ trip }) {
  const [timeLeft, setTimeLeft] = useState(null);

  useEffect(() => {
    if (!trip?.startDate) return;

    function compute() {
      const target = new Date(trip.startDate).getTime();
      const diff = target - Date.now();
      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, mins: 0, active: true });
        return;
      }
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const mins = Math.floor((diff / (1000 * 60)) % 60);
      setTimeLeft({ days, hours, mins, active: false });
    }

    compute();
    const timer = setInterval(compute, 60 * 1000);
    return () => clearInterval(timer);
  }, [trip?.startDate]);

  if (!trip) {
    return (
      <div className="journey-ticket space-y-3 rounded-xl border border-border bg-card p-6 shadow-soft">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
          <Clock className="h-4 w-4" />
          Departure Ticket
        </div>
        <h3 className="font-editorial text-xl font-bold">No upcoming departures</h3>
        <p className="text-sm text-muted-foreground">
          Sketch your next route in the planner to start your journey countdown.
        </p>
        <Button asChild size="sm">
          <Link href="/trips/new">Plan a Journey</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="journey-ticket rounded-xl border border-accent/45 bg-gradient-to-br from-card via-card to-muted/65 p-6 shadow-soft">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
          <Clock className="h-3.5 w-3.5" />
          {timeLeft?.active ? "On the Road" : "Next Departure"}
        </span>
        <span className="text-xs text-muted-foreground">{trip.destinationName}</span>
      </div>

      <h3 className="mt-2 font-editorial text-2xl font-bold text-foreground">{trip.title}</h3>

      {timeLeft && (
        <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
          {[
            { label: "Days", value: timeLeft.days },
            { label: "Hours", value: timeLeft.hours },
            { label: "Minutes", value: timeLeft.mins },
          ].map((slot) => (
            <div key={slot.label} className="rounded-lg border border-border bg-background/70 p-2.5">
              <div className="font-editorial text-2xl font-bold tabular-nums text-primary">
                {slot.value}
              </div>
              <div className="text-[11px] text-muted-foreground">{slot.label}</div>
            </div>
          ))}
        </div>
      )}

      <Button asChild size="sm" className="mt-4 w-full gap-1.5">
        <Link href={`/trips/${trip.id}/itinerary`}>
          Open Travel Diary <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </Button>
    </div>
  );
}
