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
  const [resDate, setResDate] = useState("");
  const [resTime, setResTime] = useState("");
  const [resAddress, setResAddress] = useState("");

  const [slotDay, setSlotDay] = useState("");
  const [slotStart, setSlotStart] = useState("10:00");
  const [slotEnd, setSlotEnd] = useState("12:00");
  const [slotLabel, setSlotLabel] = useState("");

  const mealPrefs = form.mealPrefs || {
    breakfast: "INCLUDED_OR_LOCAL",
    lunch: "LOCAL_QUICK",
    snacks: "CAFE_OR_STREET",
    dinner: "LOCAL_SITDOWN",
    includeRestBreak: true,
  };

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
        date: resDate || undefined,
        time: resTime || undefined,
        address: resAddress.trim() || undefined,
      },
    ];
    updateForm({ existingReservations: next });
    setResTitle("");
    setResCode("");
    setResDate("");
    setResTime("");
    setResAddress("");
  }

  function addUnavailableSlot() {
    if (!slotStart || !slotEnd || slotEnd <= slotStart) return;
    const next = [
      ...(form.unavailableSlots || []),
      {
        dayNumber: slotDay ? Math.max(1, Number(slotDay)) : null,
        startTime: slotStart,
        endTime: slotEnd,
        label: slotLabel.trim() || "Personal commitment",
      },
    ];
    updateForm({ unavailableSlots: next });
    setSlotLabel("");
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="wakeTime">Preferred Wake-Up Time</Label>
          <Input
            id="wakeTime"
            type="time"
            value={form.preferredWakeTime}
            onChange={(e) => updateForm({ preferredWakeTime: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="endTime">Sightseeing Day End</Label>
          <Input
            id="endTime"
            type="time"
            value={form.preferredEndTime || "21:30"}
            onChange={(e) => updateForm({ preferredEndTime: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sleepTime">Preferred Sleep Time</Label>
          <Input
            id="sleepTime"
            type="time"
            value={form.preferredSleepTime || "22:30"}
            onChange={(e) => updateForm({ preferredSleepTime: e.target.value })}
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

      <div className="space-y-3 rounded-xl border border-border p-4">
        <Label>Daily Meal &amp; Rest Windows</Label>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <span className="text-xs text-muted-foreground">Breakfast</span>
            <Select
              value={mealPrefs.breakfast}
              onValueChange={(val) => updateForm({ mealPrefs: { ...mealPrefs, breakfast: val } })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="INCLUDED_OR_LOCAL">Hotel / Local Cafe</SelectItem>
                <SelectItem value="QUICK">Quick Grab (30 min)</SelectItem>
                <SelectItem value="SKIP">Skip / Own arrangement</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <span className="text-xs text-muted-foreground">Lunch</span>
            <Select
              value={mealPrefs.lunch}
              onValueChange={(val) => updateForm({ mealPrefs: { ...mealPrefs, lunch: val } })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="LOCAL_QUICK">Local Restaurant</SelectItem>
                <SelectItem value="SITDOWN">Relaxed Thali / Sitdown</SelectItem>
                <SelectItem value="SKIP">Skip</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <span className="text-xs text-muted-foreground">Evening Tea / Snacks</span>
            <Select
              value={mealPrefs.snacks}
              onValueChange={(val) => updateForm({ mealPrefs: { ...mealPrefs, snacks: val } })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="CAFE_OR_STREET">Chai / Cafe / Street Food</SelectItem>
                <SelectItem value="SKIP">Skip</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <span className="text-xs text-muted-foreground">Dinner</span>
            <Select
              value={mealPrefs.dinner}
              onValueChange={(val) => updateForm({ mealPrefs: { ...mealPrefs, dinner: val } })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="LOCAL_SITDOWN">Authentic Dinner</SelectItem>
                <SelectItem value="QUICK">Quick Casual</SelectItem>
                <SelectItem value="SKIP">Skip</SelectItem>
              </SelectContent>
            </Select>
          </div>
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

      <div className="space-y-3 rounded-xl border border-border p-4">
        <Label>Existing Hotel, Transport or Ticket Reservations (Optional)</Label>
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
            className="sm:col-span-4"
            placeholder="PNR / Ref code (optional)"
            value={resCode}
            onChange={(e) => setResCode(e.target.value)}
          />
          <Input
            className="sm:col-span-3"
            type="date"
            aria-label="Booking date"
            value={resDate}
            onChange={(e) => setResDate(e.target.value)}
          />
          <Input
            className="sm:col-span-3"
            type="time"
            aria-label="Booking time"
            value={resTime}
            onChange={(e) => setResTime(e.target.value)}
          />
          <Input
            className="sm:col-span-5"
            placeholder="Station / Hotel address (optional)"
            value={resAddress}
            onChange={(e) => setResAddress(e.target.value)}
          />
          <Button type="button" variant="outline" onClick={addReservation} className="sm:col-span-1" aria-label="Add reservation">
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        {(form.existingReservations || []).length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {form.existingReservations.map((res, idx) => (
              <Badge key={`${res.title}-${idx}`} variant="outline" className="gap-1.5">
                {res.entityType}: {res.title}
                {res.date ? ` • ${res.date}` : ""}
                {res.time ? ` ${res.time}` : ""}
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

      <div className="space-y-3 rounded-xl border border-border p-4">
        <div>
          <Label>Fixed Commitments / Unavailable Slots (Optional)</Label>
          <p className="text-xs text-muted-foreground">
            Block study/work calls or personal commitments so no sightseeing is scheduled then.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-12">
          <Input
            className="sm:col-span-2"
            type="number"
            min="1"
            max="30"
            placeholder="Day # (All)"
            value={slotDay}
            onChange={(e) => setSlotDay(e.target.value)}
          />
          <Input
            className="sm:col-span-2"
            type="time"
            aria-label="Unavailable start time"
            value={slotStart}
            onChange={(e) => setSlotStart(e.target.value)}
          />
          <Input
            className="sm:col-span-2"
            type="time"
            aria-label="Unavailable end time"
            value={slotEnd}
            onChange={(e) => setSlotEnd(e.target.value)}
          />
          <Input
            className="sm:col-span-5"
            placeholder="e.g. Morning online lecture or Team meeting"
            value={slotLabel}
            onChange={(e) => setSlotLabel(e.target.value)}
          />
          <Button type="button" variant="outline" onClick={addUnavailableSlot} className="sm:col-span-1" aria-label="Add unavailable slot">
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        {(form.unavailableSlots || []).length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {form.unavailableSlots.map((slot, idx) => (
              <Badge key={`${slot.label}-${idx}`} variant="secondary" className="gap-1.5">
                {slot.dayNumber ? `Day ${slot.dayNumber}` : "All days"} {slot.startTime}–{slot.endTime}: {slot.label}
                <button
                  type="button"
                  onClick={() =>
                    updateForm({
                      unavailableSlots: form.unavailableSlots.filter((_, i) => i !== idx),
                    })
                  }
                  aria-label="Remove commitment"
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
