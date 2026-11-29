"use client";

import { useState } from "react";
import { Clock, MapPin, ShieldCheck, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const SAMPLE_PROFILES = {
  balanced: {
    label: "Mountain Escape (Manali)",
    estimatedCost: "₹2,450",
    travelTime: "38 min transit",
    activities: [
      {
        slot: "Morning",
        time: "09:00 – 11:00",
        title: "Hadimba Cedar Forest & Temple",
        location: "Dhungri Forest, Manali",
        cost: "₹150",
        basis: "Estimated entry & local walk",
        status: "VERIFIED",
      },
      {
        slot: "Afternoon",
        time: "12:30 – 14:30",
        title: "Riverside Himachali Trout Lunch",
        location: "Old Manali Bridge Road",
        cost: "₹1,200",
        basis: "Estimated average for 2 travellers",
        status: "ESTIMATED",
      },
      {
        slot: "Evening",
        time: "16:00 – 18:15",
        title: "Vashisht Village Hot Springs",
        location: "Vashisht, Kullu Valley",
        cost: "₹1,100",
        basis: "Estimated local cab & tea",
        status: "ESTIMATED",
      },
    ],
  },
  cultural: {
    label: "Heritage Walk (Jaipur)",
    estimatedCost: "₹3,100",
    travelTime: "29 min transit",
    activities: [
      {
        slot: "Morning",
        time: "08:30 – 11:30",
        title: "Amber Fort Courtyard Tour",
        location: "Devisinghpura, Amer",
        cost: "₹1,000",
        basis: "Estimated composite ticket & audio guide",
        status: "VERIFIED",
      },
      {
        slot: "Afternoon",
        time: "13:00 – 15:00",
        title: "Jantar Mantar & City Palace",
        location: "Tulsi Marg, Old City",
        cost: "₹1,300",
        basis: "Estimated entry & lunch nearby",
        status: "VERIFIED",
      },
      {
        slot: "Evening",
        time: "17:00 – 19:00",
        title: "Nahargarh Fort Sunset Overlook",
        location: "Krishna Nagar, Jaipur",
        cost: "₹800",
        basis: "Estimated entry & cab return",
        status: "ESTIMATED",
      },
    ],
  },
};

export function ItineraryDemo() {
  const [selected, setSelected] = useState("balanced");
  const current = SAMPLE_PROFILES[selected];

  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-elevated">
      <div className="flex flex-col gap-3 border-b border-border bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-wrap gap-2">
          {Object.entries(SAMPLE_PROFILES).map(([key, item]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSelected(key)}
              className={cn(
                "min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-medium transition-all",
                selected === key
                  ? "bg-primary text-white shadow-xs"
                  : "bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-xs tabular-nums text-muted-foreground">
          <span>
            Est. day: <strong className="text-foreground">{current.estimatedCost}</strong>
          </span>
          <span aria-hidden="true">•</span>
          <span>{current.travelTime}</span>
        </div>
      </div>

      <div className="p-4 sm:p-6">
        <div className="relative space-y-4 pl-6 before:absolute before:bottom-3 before:left-2 before:top-3 before:w-px before:bg-border">
          {current.activities.map((act, idx) => (
            <div
              key={act.title}
              className="relative flex flex-col justify-between gap-3 rounded-2xl border border-border/80 bg-background/80 p-4 transition-colors hover:border-primary/40 sm:flex-row sm:items-center"
            >
              <span
                className="absolute -left-[22px] top-5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-card bg-primary text-[9px] font-bold text-white"
                aria-hidden="true"
              >
                {idx + 1}
              </span>

              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[11px]">
                    {act.slot}
                  </Badge>
                  <span className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {act.time}
                  </span>
                  <Badge
                    variant={act.status === "VERIFIED" ? "success" : "accent"}
                    className="text-[11px]"
                  >
                    {act.status === "VERIFIED" ? (
                      <ShieldCheck className="h-3 w-3" />
                    ) : (
                      <Info className="h-3 w-3" />
                    )}
                    {act.status === "VERIFIED" ? "Verified Place" : "Estimated Cost"}
                  </Badge>
                </div>
                <h4 className="font-display text-base font-semibold text-foreground">{act.title}</h4>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="truncate">{act.location}</span>
                </p>
              </div>

              <div className="border-t border-border/60 pt-2 text-left sm:border-0 sm:pt-0 sm:text-right">
                <div className="font-display text-base font-bold tabular-nums text-primary">
                  {act.cost}
                </div>
                <div className="text-[11px] text-muted-foreground">{act.basis}</div>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
          Demo preview: generated itineraries verify locations via Geoapify, enrich with OpenWeather
          forecasts, and explicitly separate verified vs. estimated costs.
        </p>
      </div>
    </div>
  );
}
