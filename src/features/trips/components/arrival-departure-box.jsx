"use client";

import { useState } from "react";
import { Clock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { getTripTimingError } from "@/lib/trip-timing";

export function ArrivalDepartureBox({
  originDepartureTime = "",
  arrivalDate = "",
  arrivalTime = "",
  departureTime = "",
  requiredReturnDate = "",
  requiredReturnTime = "",
  onOriginDepartureChange,
  onArrivalDateChange,
  onArrivalChange,
  onDepartureChange,
  onRequiredReturnDateChange,
  onRequiredReturnTimeChange,
  originDepartureId = "originDepartureTime",
  arrivalId = "arrivalTime",
  departureId = "departureTime",
  requiredReturnDateId = "requiredReturnDate",
  requiredReturnTimeId = "requiredReturnTime",
  startDate = "",
  endDate = "",
  isRoundTrip = true,
  timezone,
  disabled = false,
  title = "Arrival and departure",
  description,
  className,
}) {
  const [advancedOpen, setAdvancedOpen] = useState(() =>
    Boolean(originDepartureTime || requiredReturnDate || requiredReturnTime)
  );
  const issue = getTripTimingError({
    startDate,
    endDate,
    arrivalDate,
    originDepartureTime,
    arrivalTime,
    departureTime,
    requiredReturnDate,
    requiredReturnTime,
    isRoundTrip,
  });
  const showAdvanced =
    onOriginDepartureChange ||
    (isRoundTrip && (onRequiredReturnDateChange || onRequiredReturnTimeChange));

  function field({ id, label, value, onChange, type = "time", min, max, help, name }) {
    if (!onChange) return null;
    return (
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          type={type}
          min={min}
          max={max}
          value={value}
          disabled={disabled}
          aria-invalid={issue?.field === name || undefined}
          aria-describedby={help ? id + "-help" : undefined}
          onChange={(event) => onChange(event.target.value)}
          className="bg-background"
        />
        {help && (
          <p id={id + "-help"} className="text-xs text-muted-foreground">
            {help}
          </p>
        )}
      </div>
    );
  }

  return (
    <section
      className={cn(
        "space-y-4 rounded-xl border border-primary/25 bg-primary/[0.04] p-4",
        className
      )}
    >
      <div className="flex items-start gap-2.5">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {description ||
              "Use the destination's local clock for all times. Leave unknown times blank and the plan will show its assumptions."}
            {timezone ? " Time zone: " + timezone + "." : ""}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {field({
          id: arrivalId + "-date",
          name: "arrivalDate",
          label: "Arrival date",
          value: arrivalDate,
          onChange: onArrivalDateChange,
          type: "date",
          min: startDate || undefined,
          max: endDate || undefined,
          help: startDate
            ? "Defaults to " + startDate + ". Change for overnight travel."
            : undefined,
        })}
        {field({
          id: arrivalId,
          name: "arrivalTime",
          label: "Arrival time",
          value: arrivalTime,
          onChange: onArrivalChange,
          help: "When you reach the destination airport, station, or starting point.",
        })}
        {field({
          id: departureId,
          name: "departureTime",
          label: "Departure time",
          value: departureTime,
          onChange: onDepartureChange,
          help: endDate
            ? "When you depart on " + endDate + "."
            : "When you depart on the last day.",
        })}
      </div>

      {showAdvanced && (
        <details
          open={advancedOpen}
          onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
          className="border-t border-primary/15 pt-3"
        >
          <summary className="cursor-pointer text-sm font-medium">
            Starting point and return deadline
          </summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            {field({
              id: originDepartureId,
              name: "originDepartureTime",
              label: "Leave starting point at",
              value: originDepartureTime,
              onChange: onOriginDepartureChange,
              help: startDate ? "Your trip starts on " + startDate + "." : undefined,
            })}
            {isRoundTrip &&
              field({
                id: requiredReturnDateId,
                name: "requiredReturnDate",
                label: "Return deadline date",
                value: requiredReturnDate,
                onChange: onRequiredReturnDateChange,
                type: "date",
                min: arrivalDate || startDate || undefined,
                help: endDate
                  ? "Defaults to " + endDate + " when a deadline time is set."
                  : undefined,
              })}
            {isRoundTrip &&
              field({
                id: requiredReturnTimeId,
                name: "requiredReturnTime",
                label: "Must be back by",
                value: requiredReturnTime,
                onChange: onRequiredReturnTimeChange,
              })}
          </div>
        </details>
      )}
      {issue && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {issue.message}
        </p>
      )}
    </section>
  );
}
