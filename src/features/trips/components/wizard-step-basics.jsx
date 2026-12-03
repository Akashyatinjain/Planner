"use client";

import { useState } from "react";
import { MapPin, Plus, Trash2 } from "lucide-react";
import { LocationAutocomplete } from "@/components/wizard/location-autocomplete";
import { ArrivalDepartureBox } from "@/features/trips/components/arrival-departure-box";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CURRENCIES } from "@/lib/constants";
import { cn } from "@/lib/utils";

const TRAVELLER_OPTIONS = [
  { value: "SOLO", label: "Solo", adults: 1, children: 0 },
  { value: "COUPLE", label: "Couple", adults: 2, children: 0 },
  { value: "FAMILY", label: "Family", adults: 2, children: 2 },
  { value: "FRIENDS", label: "Friends", adults: 4, children: 0 },
  { value: "GROUP", label: "Group", adults: 6, children: 0 },
];

export function WizardStepBasics({ form, updateForm, durationDays, totalTravellers }) {
  const [extraDestInput, setExtraDestInput] = useState("");

  function addExtraStop() {
    const cleaned = extraDestInput.trim();
    if (!cleaned) return;
    const existing = form.additionalDestinations || [];
    if (!existing.includes(cleaned)) {
      updateForm({ additionalDestinations: [...existing, cleaned] });
    }
    setExtraDestInput("");
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <Label htmlFor="tripTitle">Trip Name (Optional)</Label>
        <Input
          id="tripTitle"
          placeholder="Auto-generated if left blank (e.g. Manali Winter Escape)"
          value={form.title}
          onChange={(e) => updateForm({ title: e.target.value })}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="originName">Starting City *</Label>
          <LocationAutocomplete
            id="originName"
            value={form.originName}
            onChange={(val) => updateForm({ originName: val, originLat: null, originLng: null })}
            onSelectLocation={(loc) =>
              updateForm({
                originName: loc.formatted,
                originLat: loc.latitude,
                originLng: loc.longitude,
              })
            }
            verified={Boolean(form.originLat && form.originLng)}
            placeholder="e.g. Mumbai, India"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="destinationName">Primary Destination *</Label>
          <LocationAutocomplete
            id="destinationName"
            value={form.destinationName}
            onChange={(val) =>
              updateForm({
                destinationName: val,
                destinationLat: null,
                destinationLng: null,
              })
            }
            onSelectLocation={(loc) =>
              updateForm({
                destinationName: loc.formatted,
                destinationCity: loc.city,
                destinationCountry: loc.country,
                destinationLat: loc.latitude,
                destinationLng: loc.longitude,
              })
            }
            verified={Boolean(form.destinationLat && form.destinationLng)}
            placeholder="e.g. Manali, Himachal Pradesh"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="destCountry">Country</Label>
          <Input
            id="destCountry"
            placeholder="Auto-filled or enter manually"
            value={form.destinationCountry}
            onChange={(e) => updateForm({ destinationCountry: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="destCity">City / Region</Label>
          <Input
            id="destCity"
            placeholder="Auto-filled or enter manually"
            value={form.destinationCity}
            onChange={(e) => updateForm({ destinationCity: e.target.value })}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Additional Destinations / Multi-City Stops</Label>
        <div className="flex gap-2">
          <Input
            placeholder="Add another city (e.g. Kasol, Amritsar)..."
            value={extraDestInput}
            onChange={(e) => setExtraDestInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addExtraStop();
              }
            }}
          />
          <Button type="button" variant="outline" onClick={addExtraStop} aria-label="Add stop">
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        {(form.additionalDestinations || []).length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {form.additionalDestinations.map((dest) => (
              <Badge key={dest} variant="secondary" className="gap-1.5">
                <MapPin className="h-3 w-3" />
                {dest}
                <button
                  type="button"
                  onClick={() =>
                    updateForm({
                      additionalDestinations: form.additionalDestinations.filter((d) => d !== dest),
                    })
                  }
                  aria-label={`Remove ${dest}`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="startDate">Departure Date *</Label>
          <Input
            id="startDate"
            type="date"
            value={form.startDate}
            onChange={(e) => updateForm({ startDate: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="endDate">Return Date *</Label>
          <Input
            id="endDate"
            type="date"
            value={form.endDate}
            min={form.startDate}
            onChange={(e) => updateForm({ endDate: e.target.value })}
          />
        </div>
      </div>

      <ArrivalDepartureBox
        arrivalId="wizard-step1-arrival"
        departureId="wizard-step1-departure"
        arrivalTime={form.arrivalTime || ""}
        departureTime={form.departureTime || ""}
        onArrivalChange={(val) => updateForm({ arrivalTime: val })}
        onDepartureChange={(val) => updateForm({ departureTime: val })}
        transportModes={form.transportModes}
        isSameDay={Boolean(form.startDate && form.endDate && form.startDate === form.endDate)}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-xl border border-border p-3.5">
          <div>
            <div className="text-sm font-medium">Round-trip journey</div>
            <div className="text-xs text-muted-foreground">Disable for one-way travel.</div>
          </div>
          <Switch
            checked={form.isRoundTrip}
            onCheckedChange={(checked) => updateForm({ isRoundTrip: checked })}
          />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border p-3.5">
          <div>
            <div className="text-sm font-medium">Flexible dates</div>
            <div className="text-xs text-muted-foreground">
              {durationDays} days planned ({form.flexibleDates ? "±2 days" : "fixed"}).
            </div>
          </div>
          <Switch
            checked={form.flexibleDates}
            onCheckedChange={(checked) => updateForm({ flexibleDates: checked })}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Party Type &amp; Travellers ({totalTravellers} total)</Label>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {TRAVELLER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() =>
                updateForm({
                  travellerType: opt.value,
                  adultsCount: opt.adults,
                  childrenCount: opt.children,
                })
              }
              className={cn(
                "min-h-[44px] rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors",
                form.travellerType === opt.value
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border hover:bg-muted"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="adultsCount">Adults (13+ yrs)</Label>
          <Input
            id="adultsCount"
            type="number"
            min="1"
            max="50"
            value={form.adultsCount}
            onChange={(e) => updateForm({ adultsCount: Number(e.target.value) || 1 })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="childrenCount">Children (0–12 yrs)</Label>
          <Input
            id="childrenCount"
            type="number"
            min="0"
            max="50"
            value={form.childrenCount}
            onChange={(e) => updateForm({ childrenCount: Number(e.target.value) || 0 })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Travel Currency</Label>
          <Select value={form.currency} onValueChange={(val) => updateForm({ currency: val })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}
