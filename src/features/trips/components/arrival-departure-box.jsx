"use client";

import { CalendarClock, Clock, Home, PlaneLanding, PlaneTakeoff, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Reusable arrival, departure, and door-to-door deadline box shown before itinerary preparation.
 * Feeds `originDepartureTime`, `arrivalTime`, `departureTime`, `requiredReturnDate`,
 * and `requiredReturnTime` into the end-to-end itinerary & reverse return solver.
 */
export function ArrivalDepartureBox({
  originDepartureTime = "",
  arrivalTime = "",
  departureTime = "",
  requiredReturnDate = "",
  requiredReturnTime = "",
  onOriginDepartureChange,
  onArrivalChange,
  onDepartureChange,
  onRequiredReturnDateChange,
  onRequiredReturnTimeChange,
  originDepartureId = "originDepartureTime",
  arrivalId = "arrivalTime",
  departureId = "departureTime",
  requiredReturnDateId = "requiredReturnDate",
  requiredReturnTimeId = "requiredReturnTime",
  minReturnDate = "",
  transportModes = [],
  isSameDay = false,
  disabled = false,
  title = "Destination Arrival & Leaving Times (Optional)",
  description = "Tell us when you reach the destination on Day 1 and when you leave on the final day so activities don't overlap travel.",
  className,
}) {
  const isFlight = Array.isArray(transportModes) && transportModes.includes("FLIGHT");
  const hasSameDayConflict =
    Boolean(isSameDay && arrivalTime && departureTime && departureTime <= arrivalTime);
  const showDoorToDoor = Boolean(
    onOriginDepartureChange || onRequiredReturnDateChange || onRequiredReturnTimeChange
  );

  return (
    <div
      className={cn(
        "space-y-3 rounded-xl border border-primary/25 bg-primary/[0.04] p-4",
        className
      )}
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
          <Clock className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-foreground">{title}</div>
          <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>
        </div>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={arrivalId} className="flex items-center gap-1.5 text-xs font-medium">
            <PlaneLanding className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Reaching Destination At (Day 1)</span>
          </Label>
          <div className="flex items-center gap-1.5">
            <Input
              id={arrivalId}
              type="time"
              value={arrivalTime || ""}
              disabled={disabled}
              onChange={(e) => onArrivalChange?.(e.target.value)}
              className="bg-background"
            />
            {arrivalTime && !disabled && (
              <button
                type="button"
                aria-label="Clear reaching destination time"
                onClick={() => onArrivalChange?.("")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {arrivalTime
              ? `Day 1 plans begin ~${isFlight ? 90 : 45} min after ${arrivalTime} arrival.`
              : "Leave blank for morning start according to your pace."}
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={departureId} className="flex items-center gap-1.5 text-xs font-medium">
            <PlaneTakeoff className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
            <span>Leaving Destination At (Final Day)</span>
          </Label>
          <div className="flex items-center gap-1.5">
            <Input
              id={departureId}
              type="time"
              value={departureTime || ""}
              disabled={disabled}
              onChange={(e) => onDepartureChange?.(e.target.value)}
              className="bg-background"
            />
            {departureTime && !disabled && (
              <button
                type="button"
                aria-label="Clear leaving destination time"
                onClick={() => onDepartureChange?.("")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {departureTime
              ? `Final day finishes ~${isFlight ? 150 : 60} min ahead of ${departureTime} departure.`
              : "Leave blank to schedule activities up to your preferred evening end."}
          </p>
        </div>
      </div>

      {showDoorToDoor && (
        <div className="border-t border-primary/15 pt-3">
          <p className="mb-2.5 text-[11px] font-medium text-muted-foreground">
            Door-to-Door Origin &amp; Return Deadline (used to calculate station/airport buffers and backwards return cutoffs)
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {onOriginDepartureChange && (
              <div className="space-y-1.5">
                <Label htmlFor={originDepartureId} className="flex items-center gap-1.5 text-xs font-medium">
                  <Home className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>Leave Starting Point At</span>
                </Label>
                <div className="flex items-center gap-1.5">
                  <Input
                    id={originDepartureId}
                    type="time"
                    value={originDepartureTime || ""}
                    disabled={disabled}
                    onChange={(e) => onOriginDepartureChange(e.target.value)}
                    className="bg-background"
                  />
                  {originDepartureTime && !disabled && (
                    <button
                      type="button"
                      aria-label="Clear origin departure time"
                      onClick={() => onOriginDepartureChange("")}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {onRequiredReturnDateChange && (
              <div className="space-y-1.5">
                <Label htmlFor={requiredReturnDateId} className="flex items-center gap-1.5 text-xs font-medium">
                  <CalendarClock className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                  <span>Must Be Back On Date</span>
                </Label>
                <Input
                  id={requiredReturnDateId}
                  type="date"
                  min={minReturnDate || undefined}
                  value={requiredReturnDate || ""}
                  disabled={disabled}
                  onChange={(e) => onRequiredReturnDateChange(e.target.value)}
                  className="bg-background"
                />
              </div>
            )}

            {onRequiredReturnTimeChange && (
              <div className="space-y-1.5">
                <Label htmlFor={requiredReturnTimeId} className="flex items-center gap-1.5 text-xs font-medium">
                  <Clock className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                  <span>Must Reach Back By</span>
                </Label>
                <div className="flex items-center gap-1.5">
                  <Input
                    id={requiredReturnTimeId}
                    type="time"
                    value={requiredReturnTime || ""}
                    disabled={disabled}
                    onChange={(e) => onRequiredReturnTimeChange(e.target.value)}
                    className="bg-background"
                  />
                  {requiredReturnTime && !disabled && (
                    <button
                      type="button"
                      aria-label="Clear required return time"
                      onClick={() => onRequiredReturnTimeChange("")}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {hasSameDayConflict && (
        <p role="alert" className="text-xs font-medium text-destructive">
          On a single-day trip, leaving time must be later than reaching destination time.
        </p>
      )}
    </div>
  );
}
