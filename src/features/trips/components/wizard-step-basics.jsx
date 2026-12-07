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
import { CURRENCIES, ORIGIN_LOCATION_TYPES } from "@/lib/constants";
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
  const [extraDestNights, setExtraDestNights] = useState(1);
  const [showCustomReturn, setShowCustomReturn] = useState(Boolean(form.returnLocationName));

  function stopLabel(stop) {
    if (typeof stop === "string") return stop;
    if (!stop) return "";
    return `${stop.name}${stop.nights ? ` (${stop.nights}n)` : ""}`;
  }

  function stopKey(stop) {
    return typeof stop === "string" ? stop : stop?.name || "";
  }

  function addExtraStop(customLoc = null) {
    const existing = form.additionalDestinations || [];
    if (customLoc && customLoc.formatted) {
      const exists = existing.some(
        (d) => stopKey(d).toLowerCase() === customLoc.formatted.toLowerCase()
      );
      if (!exists) {
        updateForm({
          additionalDestinations: [
            ...existing,
            {
              name: customLoc.formatted,
              city: customLoc.city || null,
              country: customLoc.country || null,
              latitude: customLoc.latitude ?? null,
              longitude: customLoc.longitude ?? null,
              nights: Math.max(1, Number(extraDestNights) || 1),
            },
          ],
        });
      }
      setExtraDestInput("");
      return;
    }

    const cleaned = extraDestInput.trim();
    if (!cleaned) return;
    if (!existing.some((d) => stopKey(d).toLowerCase() === cleaned.toLowerCase())) {
      updateForm({
        additionalDestinations: [
          ...existing,
          { name: cleaned, nights: Math.max(1, Number(extraDestNights) || 1) },
        ],
      });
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
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="originName">Starting Location *</Label>
            <Select
              value={form.originLocationType || "HOME"}
              onValueChange={(val) => updateForm({ originLocationType: val })}
            >
              <SelectTrigger className="h-7 w-[145px] text-xs" aria-label="Starting location type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ORIGIN_LOCATION_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <LocationAutocomplete
            id="originName"
            value={form.originName}
            onChange={(val) => updateForm({ originName: val, originLat: null, originLng: null })}
            onSelectLocation={(loc) =>
              updateForm({
                originName: loc.formatted,
                originCountry: loc.country || form.originCountry || "",
                originLat: loc.latitude,
                originLng: loc.longitude,
              })
            }
            verified={Boolean(form.originLat && form.originLng)}
            placeholder="e.g. Home / Campus / Mumbai Central..."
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

      <div className="space-y-2 rounded-xl border border-border/80 bg-muted/20 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-medium">Return to a different final location?</div>
            <p className="text-xs text-muted-foreground">
              e.g. Leave from Home, return directly to College, Office, or Airport.
            </p>
          </div>
          <Switch
            checked={showCustomReturn}
            onCheckedChange={(checked) => {
              setShowCustomReturn(checked);
              if (!checked) {
                updateForm({ returnLocationName: "", returnLat: null, returnLng: null });
              }
            }}
          />
        </div>
        {showCustomReturn && (
          <div className="space-y-1.5 pt-1">
            <Label htmlFor="returnLocationName">Final Return Location</Label>
            <LocationAutocomplete
              id="returnLocationName"
              value={form.returnLocationName || ""}
              onChange={(val) =>
                updateForm({ returnLocationName: val, returnLat: null, returnLng: null })
              }
              onSelectLocation={(loc) =>
                updateForm({
                  returnLocationName: loc.formatted,
                  returnLat: loc.latitude,
                  returnLng: loc.longitude,
                })
              }
              verified={Boolean(form.returnLat && form.returnLng)}
              placeholder="e.g. IIT Bombay Campus, Hostel, or Airport"
            />
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Label>Additional Destinations / Multi-City Stops</Label>
        <div className="flex flex-wrap gap-2 sm:flex-nowrap">
          <div className="min-w-[200px] flex-1">
            <LocationAutocomplete
              placeholder="Add another city (e.g. Kasol, Amritsar)..."
              value={extraDestInput}
              onChange={setExtraDestInput}
              onSelectLocation={(loc) => addExtraStop(loc)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addExtraStop();
                }
              }}
            />
          </div>
          <Input
            type="number"
            min="1"
            max="30"
            aria-label="Nights at stop"
            value={extraDestNights}
            onChange={(e) => setExtraDestNights(Math.max(1, Number(e.target.value) || 1))}
            className="w-20"
            title="Nights"
          />
          <Button type="button" variant="outline" onClick={() => addExtraStop()} aria-label="Add stop">
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        {(form.additionalDestinations || []).length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {form.additionalDestinations.map((dest) => {
              const key = stopKey(dest);
              return (
                <Badge key={key} variant="secondary" className="gap-1.5">
                  <MapPin className="h-3 w-3" />
                  {stopLabel(dest)}
                  <button
                    type="button"
                    onClick={() =>
                      updateForm({
                        additionalDestinations: form.additionalDestinations.filter(
                          (d) => stopKey(d) !== key
                        ),
                      })
                    }
                    aria-label={`Remove ${key}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </Badge>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="startDate">Trip start date *</Label>
          <Input
            id="startDate"
            type="date"
            value={form.startDate}
            onChange={(e) => updateForm({ startDate: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="endDate">Leave destination on *</Label>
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
        originDepartureId="wizard-step1-origin-departure"
        arrivalId="wizard-step1-arrival"
        departureId="wizard-step1-departure"
        requiredReturnDateId="wizard-step1-return-date"
        requiredReturnTimeId="wizard-step1-return-time"
        originDepartureTime={form.originDepartureTime || ""}
        arrivalDate={form.arrivalDate || ""}
        arrivalTime={form.arrivalTime || ""}
        departureTime={form.departureTime || ""}
        requiredReturnDate={form.requiredReturnDate || ""}
        requiredReturnTime={form.requiredReturnTime || ""}
        startDate={form.startDate}
        endDate={form.endDate}
        isRoundTrip={form.isRoundTrip}
        onOriginDepartureChange={(val) => updateForm({ originDepartureTime: val })}
        onArrivalDateChange={(value) => updateForm({ arrivalDate: value })}
        onArrivalChange={(val) => updateForm({ arrivalTime: val })}
        onDepartureChange={(val) => updateForm({ departureTime: val })}
        onRequiredReturnDateChange={(val) => updateForm({ requiredReturnDate: val })}
        onRequiredReturnTimeChange={(val) => updateForm({ requiredReturnTime: val })}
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
