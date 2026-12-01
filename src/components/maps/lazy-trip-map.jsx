"use client";

import { lazy, Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const TripMap = lazy(() => import("./trip-map").then((module) => ({ default: module.TripMap })));

export function LazyTripMap({ heightClass = "h-[520px]", ...props }) {
  return (
    <Suspense
      fallback={
        <Skeleton
          role="status"
          aria-label="Loading map"
          className={cn("w-full rounded-2xl", heightClass)}
        />
      }
    >
      <TripMap {...props} heightClass={heightClass} />
    </Suspense>
  );
}
