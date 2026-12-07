"use client";

import { Check, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ArrivalDepartureBox } from "@/features/trips/components/arrival-departure-box";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

const PIPELINE_STEPS = [
  { stage: "QUEUED", label: "Waiting to start…" },
  { stage: "FETCHING_DATA", label: "Looking up places and travel information…" },
  { stage: "VERIFYING_PLACES", label: "Finding stops that fit your trip…" },
  { stage: "OPTIMIZING_ROUTES", label: "Planning routes and travel buffers…" },
  { stage: "GENERATING", label: "Adding tips for your scheduled stops…" },
  { stage: "VALIDATING", label: "Checking the plan and saving your itinerary…" },
];

export function WizardStepReview({
  form,
  updateForm,
  durationDays,
  totalGroupBudget,
  perPersonBudget,
  setStep,
  generating,
  activeJob,
  generationError,
  onCancelGeneration,
  cancellingGeneration,
}) {
  const currentIdx = Math.max(
    0,
    PIPELINE_STEPS.findIndex((s) => s.stage === activeJob?.currentStage)
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold">Review Trip Preferences</h2>
        <p className="text-sm text-muted-foreground">
          Verify your configuration below, save as a draft across devices, or launch background
          itinerary generation.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 rounded-xl border border-border p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Trip Basics</span>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-xs font-medium text-primary hover:underline"
            >
              Edit
            </button>
          </div>
          <p>
            <strong>Origin:</strong> {form.originName} ({form.originLocationType || "HOME"})
            {form.returnLocationName ? ` → Return to ${form.returnLocationName}` : ""}
          </p>
          <p>
            <strong>Destination:</strong> {form.destinationName}
            {(form.additionalDestinations || []).length > 0
              ? ` (+${form.additionalDestinations.map((d) => (typeof d === "string" ? d : d.name)).join(", ")})`
              : ""}
          </p>
          <p>
            <strong>Dates:</strong> {form.startDate} to {form.endDate} ({durationDays} days
            {form.flexibleDates ? ", flexible" : ""})
          </p>
          <p>
            <strong>Door-to-Door Schedule:</strong>{" "}
            {form.originDepartureTime ? `Leave origin ${form.originDepartureTime} • ` : ""}
            Arrive {form.arrivalDate || form.startDate} {form.arrivalTime || "(time flexible)"} · Leave {form.endDate} {form.departureTime || "(time flexible)"}
            {form.isRoundTrip && form.requiredReturnTime
              ? ` • Back by ${form.requiredReturnDate || form.endDate} ${form.requiredReturnTime}`
              : ""}
          </p>
          <p>
            <strong>Party:</strong> {form.adultsCount} adults, {form.childrenCount} children (
            {form.travellerType})
          </p>
        </div>

        <div className="space-y-2 rounded-xl border border-border p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Budget &amp; Transit</span>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="text-xs font-medium text-primary hover:underline"
            >
              Edit
            </button>
          </div>
          <p>
            <strong>Total Group Budget:</strong> {formatMoney(totalGroupBudget, form.currency)} (
            {form.travelStyle})
          </p>
          <p>
            <strong>Per Person:</strong> {formatMoney(perPersonBudget, form.currency)}
          </p>
          <p>
            <strong>Transport:</strong> {(form.transportModes || []).join(", ") || "Flexible"}
          </p>
          <p>
            <strong>Stays:</strong> {(form.accommodationPrefs || []).join(", ") || "Flexible"}
          </p>
        </div>

        <div className="space-y-2 rounded-xl border border-border p-4 text-sm sm:col-span-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Interests &amp; Personalization</span>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="text-xs font-medium text-primary hover:underline"
            >
              Edit
            </button>
          </div>
          <p>
            <strong>Pace:</strong> {form.pace} • <strong>Hours:</strong> {form.preferredWakeTime} –{" "}
            {form.preferredEndTime || "21:30"} (Sleep {form.preferredSleepTime || "22:30"})
          </p>
          <p>
            <strong>Interests:</strong> {(form.interests || []).join(", ") || "General sightseeing"}
          </p>
          {(form.dietaryPrefs || []).length > 0 && (
            <p>
              <strong>Dietary:</strong> {form.dietaryPrefs.join(", ")}
            </p>
          )}
          {(form.unavailableSlots || []).length > 0 && (
            <p>
              <strong>Blocked Commitments:</strong>{" "}
              {form.unavailableSlots.map((s) => `${s.label} (${s.startTime}–${s.endTime})`).join(", ")}
            </p>
          )}
          {(form.existingReservations || []).length > 0 && (
            <p>
              <strong>Pre-booked Reservations:</strong>{" "}
              {form.existingReservations.map((r) => r.title).join(", ")}
            </p>
          )}
        </div>
      </div>

      <ArrivalDepartureBox
        originDepartureId="review-origin-departure-time"
        arrivalId="review-arrival-time"
        departureId="review-departure-time"
        requiredReturnDateId="review-return-date"
        requiredReturnTimeId="review-return-time"
        originDepartureTime={form.originDepartureTime || ""}
        arrivalDate={form.arrivalDate || ""}
        arrivalTime={form.arrivalTime || ""}
        departureTime={form.departureTime || ""}
        requiredReturnDate={form.requiredReturnDate || ""}
        requiredReturnTime={form.requiredReturnTime || ""}
        startDate={form.startDate}
        endDate={form.endDate}
        isRoundTrip={form.isRoundTrip}
        onOriginDepartureChange={(val) => updateForm?.({ originDepartureTime: val })}
        onArrivalDateChange={(value) => updateForm?.({ arrivalDate: value })}
        onArrivalChange={(val) => updateForm?.({ arrivalTime: val })}
        onDepartureChange={(val) => updateForm?.({ departureTime: val })}
        onRequiredReturnDateChange={(val) => updateForm?.({ requiredReturnDate: val })}
        onRequiredReturnTimeChange={(val) => updateForm?.({ requiredReturnTime: val })}
        disabled={generating || !updateForm}
        title="Review your travel times"
      />

      {generating && (
        <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-900 dark:bg-emerald-950/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-base font-semibold text-primary">
              <Loader2 className="h-5 w-5 animate-spin" />
              Crafting verified itinerary ({activeJob?.progressPct ?? 10}%)
            </div>
            {activeJob?.id && onCancelGeneration && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onCancelGeneration}
                disabled={cancellingGeneration}
                className="gap-1.5"
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel Job
              </Button>
            )}
          </div>
          <Progress value={activeJob?.progressPct ?? 15} />
          <ul className="space-y-1.5 text-xs">
            {PIPELINE_STEPS.map((stepObj, idx) => (
              <li
                key={stepObj.stage}
                className={cn(
                  "flex items-center gap-2",
                  idx <= currentIdx ? "font-medium text-foreground" : "text-muted-foreground"
                )}
              >
                <Check
                  className={cn(
                    "h-3.5 w-3.5",
                    idx < currentIdx
                      ? "text-success"
                      : idx === currentIdx
                        ? "text-primary"
                        : "opacity-25"
                  )}
                />
                {stepObj.label}
              </li>
            ))}
          </ul>
        </div>
      )}

      {generationError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-destructive dark:border-red-900 dark:bg-red-950/40">
          {generationError}
        </div>
      )}
    </div>
  );
}
