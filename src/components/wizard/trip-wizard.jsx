"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useWizardStore } from "@/stores/wizard-store";
import { LocationAutocomplete } from "@/components/wizard/location-autocomplete";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ACCOMMODATION_OPTIONS,
  CURRENCIES,
  DIETARY_PREFERENCES,
  TRANSPORT_MODES,
  TRAVEL_INTERESTS,
} from "@/lib/constants";
import { calculateDurationDays, cn } from "@/lib/utils";
import { formatMoney, mulMoney } from "@/lib/money";

const STEPS = [
  { id: 1, title: "Destination" },
  { id: 2, title: "Dates" },
  { id: 3, title: "Travellers" },
  { id: 4, title: "Budget" },
  { id: 5, title: "Interests" },
  { id: 6, title: "Transit & Stay" },
  { id: 7, title: "Preferences" },
  { id: 8, title: "Review" },
];

const PIPELINE_STEPS = [
  "Validating trip constraints and dates...",
  "Fetching verified places from Geoapify...",
  "Checking destination weather forecasts...",
  "Generating structured day-wise itinerary via AI...",
  "Optimizing activity sequence & computing budget...",
];

export function TripWizard({ prefillParams = {}, userDefaults = {} }) {
  const router = useRouter();
  const { step, form, setStep, updateForm, prefillFromParams, resetWizard } = useWizardStore();

  const [extraDestInput, setExtraDestInput] = useState("");
  const [mustVisitInput, setMustVisitInput] = useState("");
  const [avoidInput, setAvoidInput] = useState("");
  const [savingDraft, setSavingDraft] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [pipelineStage, setPipelineStage] = useState(0);
  const [generationError, setGenerationError] = useState("");
  const savedGenerationTrip = useRef(null);

  useEffect(() => {
    if (Object.keys(prefillParams).length > 0) {
      prefillFromParams(prefillParams);
    } else if (userDefaults?.preferredCurrency && !form.originName) {
      updateForm({
        currency: userDefaults.preferredCurrency || "INR",
        originName: userDefaults.homeCity || "",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const durationDays =
    form.startDate && form.endDate ? calculateDurationDays(form.startDate, form.endDate) : 1;
  const totalTravellers = Math.max(1, Number(form.adultsCount || 1) + Number(form.childrenCount || 0));
  const totalGroupBudget = form.isPerPersonBudget
    ? mulMoney(form.totalBudget || 0, totalTravellers).toNumber()
    : Number(form.totalBudget || 0);
  const perPersonBudget = totalTravellers > 0 ? totalGroupBudget / totalTravellers : totalGroupBudget;

  function validateStep(currentStep) {
    if (currentStep === 1) {
      if (!form.originName?.trim() || form.originName.trim().length < 2) {
        toast.error("Please enter your starting location.");
        return false;
      }
      if (!form.destinationName?.trim() || form.destinationName.trim().length < 2) {
        toast.error("Please select or enter a primary destination.");
        return false;
      }
    }
    if (currentStep === 2) {
      if (!form.startDate || !form.endDate) {
        toast.error("Please select both departure and return dates.");
        return false;
      }
      if (new Date(form.endDate) < new Date(form.startDate)) {
        toast.error("Return date cannot be earlier than departure date.");
        return false;
      }
    }
    if (currentStep === 3) {
      if (Number(form.adultsCount) < 1) {
        toast.error("At least 1 adult traveller is required.");
        return false;
      }
    }
    if (currentStep === 4) {
      if (!form.totalBudget || Number(form.totalBudget) <= 0) {
        toast.error("Please enter a valid positive budget.");
        return false;
      }
    }
    return true;
  }

  function handleNext() {
    if (!validateStep(step)) return;
    setStep(step + 1);
  }

  function toggleArrayField(field, value) {
    const current = form[field] || [];
    updateForm({
      [field]: current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value],
    });
  }

  function addTag(field, value, clearFn) {
    const cleaned = value.trim();
    if (!cleaned) return;
    const existing = form[field] || [];
    if (!existing.includes(cleaned)) {
      updateForm({ [field]: [...existing, cleaned] });
    }
    clearFn("");
  }

  async function saveTripRecord(status = "DRAFT") {
    const res = await fetch("/api/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        status,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || "Could not save trip.");
    }
    return json.data.trip;
  }

  async function handleSaveDraft() {
    if (!validateStep(1) || !validateStep(2) || !validateStep(4)) return;
    setSavingDraft(true);
    try {
      const trip = await saveTripRecord("DRAFT");
      resetWizard();
      toast.success("Trip saved as draft!");
      router.push(`/trips/${trip.id}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingDraft(false);
    }
  }

  async function handleGenerateItinerary() {
    if (!validateStep(1) || !validateStep(2) || !validateStep(4)) return;
    setGenerating(true);
    setGenerationError("");
    setPipelineStage(0);

    const interval = setInterval(() => {
      setPipelineStage((prev) => Math.min(PIPELINE_STEPS.length - 1, prev + 1));
    }, 1800);

    try {
      const details = JSON.stringify(form);
      if (savedGenerationTrip.current?.details !== details) {
        const trip = await saveTripRecord("PLANNING");
        savedGenerationTrip.current = { id: trip.id, details };
      }
      const tripId = savedGenerationTrip.current.id;
      const genRes = await fetch(`/api/trips/${tripId}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const genJson = await genRes.json().catch(() => null);
      if (!genRes.ok || !genJson?.ok) {
        throw new Error(genJson?.error || "Itinerary generation failed. Please try again.");
      }

      savedGenerationTrip.current = null;
      resetWizard();
      toast.success("Your itinerary is ready!");
      router.push(`/trips/${tripId}/itinerary`);
    } catch (err) {
      setGenerationError(err.message || "Generation failed. You can retry safely.");
      toast.error(err.message || "Generation failed.");
    } finally {
      clearInterval(interval);
      setGenerating(false);
    }
  }

  const progressPct = Math.round((step / STEPS.length) * 100);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Progress Header */}
      <div className="space-y-3 rounded-2xl border border-border/80 bg-card bg-atlas-grid p-4 shadow-soft sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Step {step} of {STEPS.length}
            </p>
            <h1 className="font-display text-xl font-bold sm:text-2xl">{STEPS[step - 1].title}</h1>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              savedGenerationTrip.current = null;
              resetWizard();
              toast.info("Wizard reset.");
            }}
            className="gap-1.5 text-muted-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        </div>

        <Progress value={progressPct} className="h-2" />

        {/* Scrollable pill strip on mobile, full 8-col grid on md+ */}
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pt-1 md:mx-0 md:grid md:grid-cols-8 md:gap-1 md:px-0">
          {STEPS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                if (s.id < step || validateStep(step)) setStep(s.id);
              }}
              className={cn(
                "flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors",
                s.id === step
                  ? "bg-primary/10 font-semibold text-primary"
                  : s.id < step
                    ? "text-foreground hover:bg-muted"
                    : "text-muted-foreground"
              )}
            >
              <span
                className={cn(
                  "flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px]",
                  s.id < step
                    ? "bg-primary text-white"
                    : s.id === step
                      ? "border border-primary text-primary"
                      : "border border-border"
                )}
              >
                {s.id < step ? <Check className="h-2.5 w-2.5" /> : s.id}
              </span>
              <span className="whitespace-nowrap md:truncate">{s.title}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Step Cards */}
      <Card>
        <CardContent className="p-6 space-y-6">
          {/* STEP 1: DESTINATION */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="tripTitle">Trip Title (Optional)</Label>
                <Input
                  id="tripTitle"
                  placeholder="e.g. Autumn Escape to Manali"
                  value={form.title}
                  onChange={(e) => updateForm({ title: e.target.value })}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="originName">Starting Location *</Label>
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
                <Label>Additional Stops / Destinations (Optional)</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="Add another city or stop..."
                    value={extraDestInput}
                    onChange={(e) => setExtraDestInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTag("additionalDestinations", extraDestInput, setExtraDestInput);
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => addTag("additionalDestinations", extraDestInput, setExtraDestInput)}
                  >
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
                              additionalDestinations: form.additionalDestinations.filter(
                                (d) => d !== dest
                              ),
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

              <div className="flex items-center justify-between rounded-xl border border-border p-4">
                <div>
                  <div className="text-sm font-medium">Round-trip journey</div>
                  <div className="text-xs text-muted-foreground">
                    Turn off for one-way multi-city travel.
                  </div>
                </div>
                <Switch
                  checked={form.isRoundTrip}
                  onCheckedChange={(checked) => updateForm({ isRoundTrip: checked })}
                />
              </div>
            </div>
          )}

          {/* STEP 2: TRAVEL DATES */}
          {step === 2 && (
            <div className="space-y-5">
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
                    min={form.startDate}
                    value={form.endDate}
                    onChange={(e) => updateForm({ endDate: e.target.value })}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/70 p-4 text-sm dark:border-emerald-900 dark:bg-emerald-950/40">
                Calculated trip duration: <strong>{durationDays} days</strong> ({Math.max(0, durationDays - 1)} nights)
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="arrivalTime">Estimated Arrival Time (Optional)</Label>
                  <Input
                    id="arrivalTime"
                    type="time"
                    value={form.arrivalTime}
                    onChange={(e) => updateForm({ arrivalTime: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="departureTime">Return Departure Time (Optional)</Label>
                  <Input
                    id="departureTime"
                    type="time"
                    value={form.departureTime}
                    onChange={(e) => updateForm({ departureTime: e.target.value })}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border p-4">
                <div>
                  <div className="text-sm font-medium">My travel dates are flexible</div>
                  <div className="text-xs text-muted-foreground">
                    Allows the AI assistant to suggest weather-optimal shifts if needed.
                  </div>
                </div>
                <Switch
                  checked={form.flexibleDates}
                  onCheckedChange={(checked) => updateForm({ flexibleDates: checked })}
                />
              </div>
            </div>
          )}

          {/* STEP 3: TRAVELLERS */}
          {step === 3 && (
            <div className="space-y-6">
              <div className="space-y-2">
                <Label>Group Type</Label>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {[
                    { value: "SOLO", label: "Solo", adults: 1, children: 0 },
                    { value: "COUPLE", label: "Couple", adults: 2, children: 0 },
                    { value: "FAMILY", label: "Family", adults: 2, children: 2 },
                    { value: "FRIENDS", label: "Friends", adults: 4, children: 0 },
                    { value: "GROUP", label: "Group", adults: 6, children: 0 },
                  ].map((opt) => (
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
                        "rounded-xl border px-3 py-3 text-sm font-medium transition-colors",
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

              <div className="grid gap-4 sm:grid-cols-2">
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
              </div>

              <div className="rounded-xl bg-muted/60 p-4 text-sm text-muted-foreground">
                Total party size: <strong className="text-foreground">{totalTravellers} travellers</strong>
              </div>
            </div>
          )}

          {/* STEP 4: BUDGET */}
          {step === 4 && (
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

                <div className="space-y-1.5">
                  <Label>Currency</Label>
                  <Select value={form.currency} onValueChange={(val) => updateForm({ currency: val })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CURRENCIES.map((c) => (
                        <SelectItem key={c.code} value={c.code}>
                          {c.code} ({c.symbol}) — {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border p-4">
                <div>
                  <div className="text-sm font-medium">Entered amount is per person</div>
                  <div className="text-xs text-muted-foreground">
                    Toggle on to multiply automatically by {totalTravellers} travellers.
                  </div>
                </div>
                <Switch
                  checked={form.isPerPersonBudget}
                  onCheckedChange={(checked) => updateForm({ isPerPersonBudget: checked })}
                />
              </div>

              <div className="grid gap-3 rounded-xl border border-emerald-200/70 bg-emerald-50/70 p-4 text-sm sm:grid-cols-2 dark:border-emerald-900 dark:bg-emerald-950/40">
                <div>
                  <div className="text-xs text-muted-foreground">Total Group Budget</div>
                  <div className="font-display text-xl font-bold text-primary">
                    {formatMoney(totalGroupBudget, form.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Per Person Share</div>
                  <div className="font-display text-xl font-bold text-foreground">
                    {formatMoney(perPersonBudget, form.currency)}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Travel Style</Label>
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    { value: "BUDGET", label: "Budget", desc: "Hostels, street food, public transit" },
                    { value: "STANDARD", label: "Standard", desc: "Comfort hotels, balanced dining & cabs" },
                    { value: "LUXURY", label: "Luxury", desc: "Boutique resorts, fine dining, private transfers" },
                  ].map((style) => (
                    <button
                      key={style.value}
                      type="button"
                      onClick={() => updateForm({ travelStyle: style.value })}
                      className={cn(
                        "rounded-xl border p-3.5 text-left transition-colors",
                        form.travelStyle === style.value
                          ? "border-primary bg-primary/10"
                          : "border-border hover:bg-muted"
                      )}
                    >
                      <div className="font-semibold text-sm">{style.label}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">{style.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-xl border border-border p-3.5">
                  <span className="text-sm font-medium">Includes travel to destination</span>
                  <Switch
                    checked={form.includesTransport}
                    onCheckedChange={(checked) => updateForm({ includesTransport: checked })}
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-border p-3.5">
                  <span className="text-sm font-medium">Includes accommodation</span>
                  <Switch
                    checked={form.includesAccommodation}
                    onCheckedChange={(checked) => updateForm({ includesAccommodation: checked })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: TRAVEL INTERESTS */}
          {step === 5 && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold">What excites your group?</h2>
                <p className="text-sm text-muted-foreground">
                  Select multiple categories so our AI ranks attractions and food spots accurately.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {TRAVEL_INTERESTS.map((interest) => {
                  const selected = (form.interests || []).includes(interest);
                  return (
                    <button
                      key={interest}
                      type="button"
                      onClick={() => toggleArrayField("interests", interest)}
                      className={cn(
                        "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                        selected
                          ? "border-primary bg-primary text-white"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {interest}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 6: TRANSPORTATION & ACCOMMODATION */}
          {step === 6 && (
            <div className="space-y-6">
              <div className="space-y-2.5">
                <Label>Preferred Transportation Modes</Label>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {TRANSPORT_MODES.map((m) => {
                    const selected = (form.transportModes || []).includes(m.value);
                    return (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => toggleArrayField("transportModes", m.value)}
                        className={cn(
                          "rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors",
                          selected
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border hover:bg-muted"
                        )}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <Label>Accommodation Preferences</Label>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {ACCOMMODATION_OPTIONS.map((a) => {
                    const selected = (form.accommodationPrefs || []).includes(a.value);
                    return (
                      <button
                        key={a.value}
                        type="button"
                        onClick={() => toggleArrayField("accommodationPrefs", a.value)}
                        className={cn(
                          "rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors",
                          selected
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border hover:bg-muted"
                        )}
                      >
                        {a.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 7: ADDITIONAL PREFERENCES */}
          {step === 7 && (
            <div className="space-y-5">
              <div className="space-y-2">
                <Label>Travel Pace</Label>
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    { value: "RELAXED", label: "Relaxed", desc: "2–3 highlights/day, long breaks" },
                    { value: "BALANCED", label: "Balanced", desc: "3–4 highlights/day, steady pace" },
                    { value: "PACKED", label: "Packed", desc: "Full-day sightseeing coverage" },
                  ].map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => updateForm({ pace: p.value })}
                      className={cn(
                        "rounded-xl border p-3.5 text-left transition-colors",
                        form.pace === p.value
                          ? "border-primary bg-primary/10"
                          : "border-border hover:bg-muted"
                      )}
                    >
                      <div className="font-semibold text-sm">{p.label}</div>
                      <div className="text-xs text-muted-foreground">{p.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="wakeTime">Preferred Wake-up Time</Label>
                  <Input
                    id="wakeTime"
                    type="time"
                    value={form.preferredWakeTime}
                    onChange={(e) => updateForm({ preferredWakeTime: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="maxTransit">Max Daily Local Transit (minutes)</Label>
                  <Input
                    id="maxTransit"
                    type="number"
                    min="15"
                    max="480"
                    value={form.maxDailyTravelMinutes || ""}
                    onChange={(e) =>
                      updateForm({ maxDailyTravelMinutes: Number(e.target.value) || null })
                    }
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Dietary Preferences</Label>
                <div className="flex flex-wrap gap-2">
                  {DIETARY_PREFERENCES.map((diet) => (
                    <button
                      key={diet}
                      type="button"
                      onClick={() => toggleArrayField("dietaryPrefs", diet)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium",
                        (form.dietaryPrefs || []).includes(diet)
                          ? "border-primary bg-primary text-white"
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
                  <Label>Must-Visit Places</Label>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Add place..."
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
                          onClick={() =>
                            updateForm({ mustVisit: form.mustVisit.filter((x) => x !== place) })
                          }
                        >
                          ×
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Places to Avoid</Label>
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
                            updateForm({
                              placesToAvoid: form.placesToAvoid.filter((x) => x !== place),
                            })
                          }
                        >
                          ×
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="accessibilityNeeds">Accessibility Requirements (Optional)</Label>
                <Input
                  id="accessibilityNeeds"
                  placeholder="e.g. Wheelchair-friendly routes, minimal steep stairs..."
                  value={form.accessibilityNeeds}
                  onChange={(e) => updateForm({ accessibilityNeeds: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="additionalInstructions">Additional Instructions for AI</Label>
                <Textarea
                  id="additionalInstructions"
                  rows={3}
                  placeholder="Any special occasions, sunset photo priorities, or nap windows..."
                  value={form.additionalInstructions}
                  onChange={(e) => updateForm({ additionalInstructions: e.target.value })}
                />
              </div>
            </div>
          )}

          {/* STEP 8: REVIEW & GENERATE */}
          {step === 8 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-lg font-semibold">Review Trip Summary</h2>
                <p className="text-sm text-muted-foreground">
                  Jump back to any step to adjust details, save as a draft, or generate your full
                  day-wise AI itinerary.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-border p-4 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Route &amp; Dates</span>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-xs text-primary hover:underline"
                    >
                      Edit
                    </button>
                  </div>
                  <p>
                    <strong>Origin:</strong> {form.originName}
                  </p>
                  <p>
                    <strong>Destination:</strong> {form.destinationName}
                  </p>
                  <p>
                    <strong>Dates:</strong> {form.startDate} to {form.endDate} ({durationDays} days)
                  </p>
                </div>

                <div className="rounded-xl border border-border p-4 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Party &amp; Budget</span>
                    <button
                      type="button"
                      onClick={() => setStep(4)}
                      className="text-xs text-primary hover:underline"
                    >
                      Edit
                    </button>
                  </div>
                  <p>
                    <strong>Travellers:</strong> {form.adultsCount} adults, {form.childrenCount}{" "}
                    children ({form.travellerType})
                  </p>
                  <p>
                    <strong>Total Group Budget:</strong>{" "}
                    {formatMoney(totalGroupBudget, form.currency)} ({form.travelStyle})
                  </p>
                  <p>
                    <strong>Per Person:</strong> {formatMoney(perPersonBudget, form.currency)}
                  </p>
                </div>

                <div className="rounded-xl border border-border p-4 space-y-2 text-sm sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Interests &amp; Preferences</span>
                    <button
                      type="button"
                      onClick={() => setStep(5)}
                      className="text-xs text-primary hover:underline"
                    >
                      Edit
                    </button>
                  </div>
                  <p>
                    <strong>Pace:</strong> {form.pace} • <strong>Interests:</strong>{" "}
                    {(form.interests || []).join(", ") || "General sightseeing"}
                  </p>
                  <p>
                    <strong>Transport:</strong> {(form.transportModes || []).join(", ") || "Flexible"}
                  </p>
                </div>
              </div>

              {generating && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-3 dark:border-emerald-900 dark:bg-emerald-950/40">
                  <div className="flex items-center gap-2 font-display text-base font-semibold text-primary">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Crafting your itinerary...
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {PIPELINE_STEPS.map((label, idx) => (
                      <li
                        key={label}
                        className={cn(
                          "flex items-center gap-2",
                          idx <= pipelineStage ? "font-medium text-foreground" : "text-muted-foreground"
                        )}
                      >
                        <Check
                          className={cn(
                            "h-3.5 w-3.5",
                            idx < pipelineStage
                              ? "text-success"
                              : idx === pipelineStage
                                ? "text-primary"
                                : "opacity-25"
                          )}
                        />
                        {label}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {generationError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-destructive dark:border-red-900 dark:bg-red-950/40">
                  {generationError}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Navigation Footer */}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={() => setStep(step - 1)}
          disabled={step === 1 || generating || savingDraft}
          className="w-full gap-1.5 sm:w-auto"
        >
          <ArrowLeft className="h-4 w-4" />
          Previous
        </Button>

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center">
          {step === 8 ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleSaveDraft}
                disabled={savingDraft || generating}
                className="w-full gap-1.5 sm:w-auto"
              >
                {savingDraft ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save as Draft
              </Button>
              <Button
                type="button"
                size="lg"
                onClick={handleGenerateItinerary}
                disabled={generating || savingDraft}
                className="w-full gap-2 sm:w-auto"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {generationError ? "Retry AI Generation" : "Generate AI Itinerary"}
              </Button>
            </>
          ) : (
            <Button type="button" onClick={handleNext} className="w-full gap-1.5 sm:w-auto">
              Next Step
              <ArrowRight className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
