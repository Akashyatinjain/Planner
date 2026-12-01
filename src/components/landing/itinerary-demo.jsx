"use client";

import { useState } from "react";
import { Clock, MapPin, ShieldCheck, Info, Train } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const SAMPLE_PROFILES = {
  rajasthan: {
    label: "Jaipur Heritage Walk",
    routeBadge: "Delhi → Jaipur · 4.5h Rail",
    estimatedCost: "₹3,100",
    travelTime: "29 min local transit",
    activities: [
      {
        slot: "Morning",
        time: "08:30 – 11:30",
        title: "Amber Fort Rajput Courtyard",
        location: "Devisinghpura, Amer",
        cost: "₹1,000",
        basis: "Estimated composite ticket & audio guide",
        status: "VERIFIED",
      },
      {
        slot: "Afternoon",
        time: "13:00 – 15:00",
        title: "Jantar Mantar & City Palace",
        location: "Tulsi Marg, Walled City",
        cost: "₹1,300",
        basis: "Estimated museum entry & nearby thali lunch",
        status: "VERIFIED",
      },
      {
        slot: "Evening",
        time: "17:00 – 19:00",
        title: "Nahargarh Fort Aravalli Sunset",
        location: "Krishna Nagar, Jaipur",
        cost: "₹800",
        basis: "Estimated entry & cab return",
        status: "ESTIMATED",
      },
    ],
  },
  himachal: {
    label: "Manali Mountain Escape",
    routeBadge: "Chandigarh → Manali · 7.5h Scenic",
    estimatedCost: "₹2,450",
    travelTime: "38 min valley transit",
    activities: [
      {
        slot: "Morning",
        time: "09:00 – 11:00",
        title: "Hadimba Deodar Forest & Temple",
        location: "Dhungri Cedar Woods, Manali",
        cost: "₹150",
        basis: "Estimated entry & morning forest walk",
        status: "VERIFIED",
      },
      {
        slot: "Afternoon",
        time: "12:30 – 14:30",
        title: "Beas Riverside Café Lunch",
        location: "Old Manali Bridge Road",
        cost: "₹1,200",
        basis: "Estimated meal for 2 travellers",
        status: "ESTIMATED",
      },
      {
        slot: "Evening",
        time: "16:00 – 18:15",
        title: "Vashisht Village Hot Springs",
        location: "Vashisht, Kullu Valley",
        cost: "₹1,100",
        basis: "Estimated local cab & evening tea",
        status: "ESTIMATED",
      },
    ],
  },
  kerala: {
    label: "Munnar & Backwaters",
    routeBadge: "Kochi → Alleppey · 2h Coastal",
    estimatedCost: "₹2,850",
    travelTime: "24 min ferry & drive",
    activities: [
      {
        slot: "Morning",
        time: "08:00 – 10:30",
        title: "Shikhara & Spice Canal Float",
        location: "Punnamada Jetty, Alappuzha",
        cost: "₹1,200",
        basis: "Estimated shared boat excursion",
        status: "VERIFIED",
      },
      {
        slot: "Afternoon",
        time: "12:30 – 14:30",
        title: "Traditional Kerala Sadya Meal",
        location: "Mullakkal Harbour Kitchen",
        cost: "₹950",
        basis: "Estimated banana-leaf thali for 2",
        status: "ESTIMATED",
      },
      {
        slot: "Evening",
        time: "16:30 – 18:30",
        title: "Marari Coconut Grove Walk",
        location: "Mararikulam Shoreline",
        cost: "₹700",
        basis: "Estimated auto-rickshaw loop",
        status: "ESTIMATED",
      },
    ],
  },
};

export function ItineraryDemo() {
  const [selected, setSelected] = useState("rajasthan");
  const current = SAMPLE_PROFILES[selected];

  return (
    <div className="journey-ticket overflow-hidden rounded-2xl border border-border bg-card shadow-elevated">
      <div className="flex flex-col gap-3 border-b border-dashed border-border bg-muted/45 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-wrap gap-2">
          {Object.entries(SAMPLE_PROFILES).map(([key, item]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSelected(key)}
              className={cn(
                "min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-medium transition-all",
                selected === key
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "border border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 rounded-full bg-secondary/10 px-2.5 py-1 font-medium text-secondary">
            <Train className="h-3 w-3" /> {current.routeBadge}
          </span>
          <span>
            Est. Day Cost:{" "}
            <strong className="tabular-nums text-foreground">{current.estimatedCost}</strong>
          </span>
        </div>
      </div>

      <div className="relative space-y-3 p-4 sm:p-6">
        {current.activities.map((act, idx) => (
          <div key={act.title} className="relative flex gap-3.5 sm:gap-4">
            {/* Indian Railway Route Line & Node */}
            <div className="flex flex-col items-center pt-1.5" aria-hidden="true">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-card text-[11px] font-bold text-primary">
                {idx + 1}
              </span>
              {idx < current.activities.length - 1 && (
                <span className="my-1 w-0.5 flex-1 border-l-2 border-dashed border-primary/35" />
              )}
            </div>

            <div className="flex flex-1 flex-col justify-between gap-2.5 rounded-xl border border-border bg-background/65 p-3.5 transition-colors hover:border-primary/40 sm:flex-row sm:items-center sm:p-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="outline" className="border-accent/50 bg-accent/10 text-foreground">
                    {act.slot}
                  </Badge>
                  <span className="flex items-center gap-1 tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-primary" />
                    {act.time}
                  </span>
                </div>
                <h4 className="font-editorial text-base font-bold text-foreground">{act.title}</h4>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3 shrink-0 text-secondary" />
                  {act.location}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-2 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
                <span className="font-editorial text-lg font-bold tabular-nums text-primary">
                  {act.cost}
                </span>
                <div className="flex items-center gap-1.5">
                  <Badge
                    variant={act.status === "VERIFIED" ? "success" : "accent"}
                    className="gap-1 text-[10px]"
                  >
                    {act.status === "VERIFIED" ? (
                      <ShieldCheck className="h-3 w-3" />
                    ) : (
                      <Info className="h-3 w-3" />
                    )}
                    {act.status}
                  </Badge>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
