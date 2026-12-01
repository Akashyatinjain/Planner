"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ACCOMMODATION_OPTIONS, TRANSPORT_MODES } from "@/lib/constants";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

const ALLOCATION_FIELDS = [
  { key: "accommodationPct", label: "Stays (%)" },
  { key: "foodPct", label: "Food (%)" },
  { key: "transportPct", label: "Transport (%)" },
  { key: "activitiesPct", label: "Activities (%)" },
  { key: "shoppingPct", label: "Shopping (%)" },
  { key: "emergencyPct", label: "Emergency (%)" },
];

export function WizardStepBudgetTransit({
  form,
  updateForm,
  toggleArrayField,
  totalGroupBudget,
  perPersonBudget,
  totalTravellers,
}) {
  const allocation = form.allocationPrefs || {
    accommodationPct: 35,
    foodPct: 20,
    transportPct: 20,
    activitiesPct: 15,
    shoppingPct: 5,
    emergencyPct: 5,
  };

  function updateAllocation(key, rawValue) {
    const val = Math.max(0, Math.min(100, Number(rawValue) || 0));
    updateForm({
      allocationPrefs: {
        ...allocation,
        [key]: val,
      },
    });
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="totalBudget">
            {form.isPerPersonBudget ? "Budget Per Person *" : "Total Group Budget *"}
          </Label>
          <Input
            id="totalBudget"
            type="number"
            min="100"
            step="100"
            value={form.totalBudget}
            onChange={(e) => updateForm({ totalBudget: Number(e.target.value) || 0 })}
          />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border p-3.5 sm:mt-6">
          <div>
            <div className="text-sm font-medium">Per-person budget</div>
            <div className="text-xs text-muted-foreground">
              Multiply by {totalTravellers} travellers automatically.
            </div>
          </div>
          <Switch
            checked={form.isPerPersonBudget}
            onCheckedChange={(checked) => updateForm({ isPerPersonBudget: checked })}
          />
        </div>
      </div>

      <div className="grid gap-3 rounded-xl border border-emerald-200/70 bg-emerald-50/70 p-4 text-sm sm:grid-cols-2 dark:border-emerald-900 dark:bg-emerald-950/40">
        <div>
          <div className="text-xs text-muted-foreground">Total Group Budget</div>
          <div className="font-display text-xl font-bold text-primary tabular-nums">
            {formatMoney(totalGroupBudget, form.currency)}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Per-Person Share</div>
          <div className="font-display text-xl font-bold text-foreground tabular-nums">
            {formatMoney(perPersonBudget, form.currency)}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <Label>Travel Style</Label>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { value: "BUDGET", label: "Budget", desc: "Hostels, street food, rail/bus" },
            { value: "STANDARD", label: "Standard", desc: "Comfort stays, balanced dining" },
            { value: "LUXURY", label: "Luxury", desc: "Resorts, fine dining, private cabs" },
          ].map((style) => (
            <button
              key={style.value}
              type="button"
              onClick={() => updateForm({ travelStyle: style.value })}
              className={cn(
                "min-h-[54px] rounded-xl border p-3.5 text-left transition-colors",
                form.travelStyle === style.value
                  ? "border-primary bg-primary/10"
                  : "border-border hover:bg-muted"
              )}
            >
              <div className="text-sm font-semibold">{style.label}</div>
              <div className="text-xs text-muted-foreground">{style.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-xl border border-border p-3.5">
          <div>
            <div className="text-sm font-medium">Include main transport in budget</div>
            <div className="text-xs text-muted-foreground">Flights, trains, or intercity buses.</div>
          </div>
          <Switch
            checked={form.includesTransport}
            onCheckedChange={(checked) => updateForm({ includesTransport: checked })}
          />
        </div>
        <div className="flex items-center justify-between rounded-xl border border-border p-3.5">
          <div>
            <div className="text-sm font-medium">Include accommodation in budget</div>
            <div className="text-xs text-muted-foreground">Estimate nightly hotel/stay totals.</div>
          </div>
          <Switch
            checked={form.includesAccommodation}
            onCheckedChange={(checked) => updateForm({ includesAccommodation: checked })}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Preferred Transportation Modes</Label>
        <div className="flex flex-wrap gap-2">
          {TRANSPORT_MODES.map((mode) => (
            <button
              key={mode.value}
              type="button"
              onClick={() => toggleArrayField("transportModes", mode.value)}
              className={cn(
                "min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                (form.transportModes || []).includes(mode.value)
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label>Accommodation Preferences</Label>
        <div className="flex flex-wrap gap-2">
          {ACCOMMODATION_OPTIONS.map((stay) => (
            <button
              key={stay.value}
              type="button"
              onClick={() => toggleArrayField("accommodationPrefs", stay.value)}
              className={cn(
                "min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                (form.accommodationPrefs || []).includes(stay.value)
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {stay.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-border p-4">
        <div className="text-sm font-medium">Budget Allocation Targets</div>
        <p className="text-xs text-muted-foreground">
          Weights automatically normalize proportionally when allocating category caps.
        </p>
        <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-3 lg:grid-cols-6">
          {ALLOCATION_FIELDS.map((field) => (
            <div key={field.key} className="space-y-1">
              <Label htmlFor={field.key} className="text-xs text-muted-foreground">
                {field.label}
              </Label>
              <Input
                id={field.key}
                type="number"
                min="0"
                max="100"
                value={allocation[field.key] ?? 0}
                onChange={(e) => updateAllocation(field.key, e.target.value)}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
