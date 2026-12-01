"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DIETARY_PREFERENCES, TRAVEL_INTERESTS } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function WizardStepInterests({ form, toggleArrayField }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Select travel experiences and priorities so the deterministic candidate selector ranks
        places that match your group.
      </p>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {TRAVEL_INTERESTS.map((interest) => {
          const active = (form.interests || []).includes(interest);
          return (
            <button
              key={interest}
              type="button"
              onClick={() => toggleArrayField("interests", interest)}
              className={cn(
                "min-h-[44px] rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors",
                active
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border hover:bg-muted"
              )}
            >
              {interest}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function WizardStepPersonalization({ form, updateForm, toggleArrayField }) {
  const [mustVisitInput, setMustVisitInput] = useState("");
  const [avoidInput, setAvoidInput] = useState("");
  const [resTitle, setResTitle] = useState("");
  const [resType, setResType] = useState("ACCOMMODATION");
  const [resCode, setResCode] = useState("");

  function addTag(field, val, clearFn) {
    const cleaned = val.trim();
    if (!cleaned) return;
    const existing = form[field] || [];
    if (!existing.includes(cleaned)) {
      updateForm({ [field]: [...existing, cleaned] });
    }
    clearFn("");
  }

  function addReservation() {
    const title = resTitle.trim();
    if (!title) return;
    const next = [
      ...(form.existingReservations || []),
      {
        entityType: resType,
        title,
        confirmationCode: resCode.trim() || undefined,
      },
    ];
    updateForm({ existingReservations: next });
    setResTitle("");
    setResCode("");
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label>Itinerary Pace</Label>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { value: "RELAXED", label: "Relaxed", desc: "2–3 highlights/day, gentle buffers" },
            { value: "BALANCED", label: "Balanced", desc: "3–4 highlights/day, steady flow" },
            { value: "PACKED", label: "Fast-Paced", desc: "Maximum daily coverage" },
          ].map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => updateForm({ pace: p.value })}
              className={cn(
                "min-h-[54px] rounded-xl border p-3.5 text-left transition-colors",
                form.pace === p.value ? "border-primary bg-primary/10" : "border-border hover:bg-muted"
              )}
            >
              <div className="text-sm font-semibold">{p.label}</div>
              <div className="text-xs text-muted-foreground">{p.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="wakeTime">Preferred Start Time</Label>
          <Input
            id="wakeTime"
            type="time"
            value={form.preferredWakeTime}
            onChange={(e) => updateForm({ preferredWakeTime: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="endTime">Preferred End Time</Label>
          <Input
            id="endTime"
            type="time"
            value={form.preferredEndTime || "21:30"}
            onChange={(e) => updateForm({ preferredEndTime: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="maxTransit">Max Daily Travel (min)</Label>
          <Input
            id="maxTransit"
            type="number"
            min="15"
            max="720"
            value={form.maxDailyTravelMinutes || ""}
            onChange={(e) => updateForm({ maxDailyTravelMinutes: Number(e.target.value) || null })}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Dietary Preferences (India Veg/Jain &amp; Global)</Label>
        <div className="flex flex-wrap gap-2">
          {DIETARY_PREFERENCES.map((diet) => (
            <button
              key={diet}
              type="button"
              onClick={() => toggleArrayField("dietaryPrefs", diet)}
              className={cn(
                "min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-medium",
                (form.dietaryPrefs || []).includes(diet)
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:text-foreground"
              )}
            >
              {diet}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Must-Visit Locations</Label>
          <div className="flex gap-2">
            <Input
              placeholder="Add must-visit place..."
              value={mustVisitInput}
              onChange={(e) => setMustVisitInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTag("mustVisit", mustVisitInput, setMustVisitInput);
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => addTag("mustVisit", mustVisitInput, setMustVisitInput)}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(form.mustVisit || []).map((place) => (
              <Badge key={place} variant="success" className="gap-1">
                {place}
                <button
                  type="button"
                  onClick={() => updateForm({ mustVisit: form.mustVisit.filter((x) => x !== place) })}
                >
                  ×
                </button>
              </Badge>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Locations to Avoid</Label>
          <div className="flex gap-2">
            <Input
              placeholder="Add place or crowd type..."
              value={avoidInput}
              onChange={(e) => setAvoidInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTag("placesToAvoid", avoidInput, setAvoidInput);
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => addTag("placesToAvoid", avoidInput, setAvoidInput)}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(form.placesToAvoid || []).map((place) => (
              <Badge key={place} variant="destructive" className="gap-1">
                {place}
                <button
                  type="button"
                  onClick={() =>
                    updateForm({ placesToAvoid: form.placesToAvoid.filter((x) => x !== place) })
                  }
                >
                  ×
                </button>
              </Badge>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-border p-4">
        <Label>Existing Hotel or Transport Reservations (Optional)</Label>
        <div className="grid gap-2 sm:grid-cols-12">
          <div className="sm:col-span-3">
            <Select value={resType} onValueChange={setResType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ACCOMMODATION">Hotel / Stay</SelectItem>
                <SelectItem value="TRANSPORT">Flight / Train / Bus</SelectItem>
                <SelectItem value="ACTIVITY">Event / Ticket</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Input
            className="sm:col-span-5"
            placeholder="e.g. Zostel Old Manali or Rajdhani 12951"
            value={resTitle}
            onChange={(e) => setResTitle(e.target.value)}
          />
          <Input
            className="sm:col-span-3"
            placeholder="PNR / Ref (opt)"
            value={resCode}
            onChange={(e) => setResCode(e.target.value)}
          />
          <Button type="button" variant="outline" onClick={addReservation} className="sm:col-span-1">
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        {(form.existingReservations || []).length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2">
            {form.existingReservations.map((res, idx) => (
              <Badge key={`${res.title}-${idx}`} variant="outline" className="gap-1.5">
                {res.entityType}: {res.title}
                {res.confirmationCode ? ` (${res.confirmationCode})` : ""}
                <button
                  type="button"
                  onClick={() =>
                    updateForm({
                      existingReservations: form.existingReservations.filter((_, i) => i !== idx),
                    })
                  }
                  aria-label="Remove reservation"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="accessibilityNeeds">Accessibility Requirements (Optional)</Label>
        <Input
          id="accessibilityNeeds"
          placeholder="e.g. Wheelchair accessible, step-free access, senior-friendly pace..."
          value={form.accessibilityNeeds}
          onChange={(e) => updateForm({ accessibilityNeeds: e.target.value })}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="additionalInstructions">Additional Notes</Label>
        <Textarea
          id="additionalInstructions"
          rows={3}
          placeholder="Special occasions, photography windows, sunset timings..."
          value={form.additionalInstructions}
          onChange={(e) => updateForm({ additionalInstructions: e.target.value })}
        />
      </div>
    </div>
  );
}
