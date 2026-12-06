"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, Loader2, RotateCcw, Save, Sparkles } from "lucide-react";
import { useWizardStore } from "@/stores/wizard-store";
import { apiRequest } from "@/lib/api-client";
import { apiAction } from "@/lib/api-action";
import { WizardStepBasics } from "@/features/trips/components/wizard-step-basics";
import { WizardStepBudgetTransit } from "@/features/trips/components/wizard-step-budget-transit";
import {
  WizardStepInterests,
  WizardStepPersonalization,
} from "@/features/trips/components/wizard-step-interests-prefs";
import { WizardStepReview } from "@/features/trips/components/wizard-step-review";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { calculateDurationDays, cn } from "@/lib/utils";
import { mulMoney } from "@/lib/money";
import { MAX_ITINERARY_DAYS } from "@/lib/constants";

const STEPS = [
  { id: 1, title: "Trip Basics" },
  { id: 2, title: "Budget & Transit" },
  { id: 3, title: "Travel Interests" },
  { id: 4, title: "Personalization" },
  { id: 5, title: "Review & Generate" },
];

export function TripWizard({ prefillParams = {}, initialDraft = null, userDefaults = {}, userId }) {
  const router = useRouter();
  const {
    step,
    ownerId,
    bindOwner,
    form,
    draftTripId,
    draftVersion,
    setStep,
    updateForm,
    setDraftMeta,
    loadServerDraft,
    prefillFromParams,
    resetWizard,
  } = useWizardStore();

  const [savingDraft, setSavingDraft] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [activeJob, setActiveJob] = useState(null);
  const [generationError, setGenerationError] = useState("");
  const savedGenerationTrip = useRef(null);
  const creationRequest = useRef(null);
  const [cancellingGeneration, setCancellingGeneration] = useState(false);

  useEffect(() => {
    if (userId) bindOwner(userId);
    if (initialDraft) {
      loadServerDraft(initialDraft);
      return;
    }
    if (Object.keys(prefillParams).length > 0) {
      prefillFromParams(prefillParams);
    } else if (userDefaults?.preferredCurrency && !useWizardStore.getState().form.originName) {
      updateForm({
        currency: userDefaults.preferredCurrency || "INR",
        originName: userDefaults.homeCity || "",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const durationDays =
    form.startDate && form.endDate ? calculateDurationDays(form.startDate, form.endDate) : 1;
  const totalTravellers = Math.max(
    1,
    Number(form.adultsCount || 1) + Number(form.childrenCount || 0)
  );
  const totalGroupBudget = form.isPerPersonBudget
    ? mulMoney(form.totalBudget || 0, totalTravellers).toNumber()
    : Number(form.totalBudget || 0);
  const perPersonBudget = totalTravellers > 0 ? totalGroupBudget / totalTravellers : totalGroupBudget;

  function validateStep(currentStep) {
    if (currentStep === 1) {
      if (!form.originName?.trim() || form.originName.trim().length < 2) {
        toast.error("Please enter your starting city.");
        return false;
      }
      if (!form.destinationName?.trim() || form.destinationName.trim().length < 2) {
        toast.error("Please select or enter a primary destination.");
        return false;
      }
      if (!form.startDate || !form.endDate || new Date(form.endDate) < new Date(form.startDate)) {
        toast.error("Please enter valid departure and return dates.");
        return false;
      }
      if (
        form.startDate === form.endDate &&
        form.arrivalTime &&
        form.departureTime &&
        form.departureTime <= form.arrivalTime
      ) {
        toast.error("Leaving time must be later than destination arrival time on a single-day trip.");
        return false;
      }
      if (
        form.requiredReturnDate &&
        form.startDate &&
        new Date(form.requiredReturnDate) < new Date(form.startDate)
      ) {
        toast.error("Final return deadline date cannot be earlier than departure date.");
        return false;
      }
      if (Number(form.adultsCount) < 1) {
        toast.error("At least 1 adult traveller is required.");
        return false;
      }
    }
    if (currentStep === 2) {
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

  async function saveTripRecord(status = "DRAFT") {
    const payload = {
      ...form,
      title: form.title?.trim() || undefined,
      returnLocationName: form.returnLocationName?.trim() || null,
      originDepartureTime: form.originDepartureTime || null,
      arrivalTime: form.arrivalTime || null,
      departureTime: form.departureTime || null,
      requiredReturnDate: form.requiredReturnDate || null,
      requiredReturnTime: form.requiredReturnTime || null,
      status,
    };

    if (draftTripId) {
      const { data } = await apiRequest(`/api/v1/trips/${draftTripId}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...payload,
          totalBudget: totalGroupBudget,
          expectedVersion: draftVersion,
        }),
      });
      setDraftMeta(data.trip.id, data.trip.version || draftVersion + 1);
      return data.trip;
    }

    const body = JSON.stringify(payload);
    if (creationRequest.current?.body !== body) {
      creationRequest.current = { body, key: crypto.randomUUID() };
    }
    const { data } = await apiRequest("/api/v1/trips", {
      method: "POST",
      body,
      idempotencyKey: creationRequest.current.key,
    });
    creationRequest.current = null;
    setDraftMeta(data.trip.id, data.trip.version || 1);
    return data.trip;
  }

  async function handleSaveDraft() {
    if (!validateStep(1) || !validateStep(2)) return;
    setSavingDraft(true);
    try {
      const trip = await saveTripRecord("DRAFT");
      toast.success("Trip draft saved cleanly!");
      router.push(`/trips/${trip.id}`);
    } catch (err) {
      toast.error(err.message || "Could not save the trip draft.", {
        description: err.requestId ? `Request reference ${err.requestId}` : undefined,
      });
    } finally {
      setSavingDraft(false);
    }
  }

  async function pollGenerationJob(jobId) {
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      const { data } = await apiRequest(`/api/v1/generation-jobs/${jobId}`, {
        method: "GET",
      });
      const job = data.job;
      setActiveJob(job);

      if (job.status === "COMPLETED") return job;
      if (job.status === "FAILED") {
        throw new Error(job.errorMessage || "Itinerary generation failed.");
      }
      if (job.status === "CANCELLED") {
        throw new Error("Itinerary generation was cancelled.");
      }

      await new Promise((r) => setTimeout(r, 900));
    }
    throw new Error("Generation job polling timed out. Check your trip workspace shortly.");
  }

  async function handleCancelGeneration() {
    if (!activeJob?.id || cancellingGeneration) return;
    setCancellingGeneration(true);
    try {
      await apiAction(`/api/v1/generation-jobs/${activeJob.id}/cancel`, { method: "POST" });
    } finally {
      setCancellingGeneration(false);
    }
  }

  async function handleGenerateItinerary() {
    if (!validateStep(1) || !validateStep(2)) return;
    if (durationDays > MAX_ITINERARY_DAYS) {
      toast.error(`The planner supports up to ${MAX_ITINERARY_DAYS} days. Shorten your trip dates to generate an itinerary.`);
      return;
    }
    setGenerating(true);
    setGenerationError("");
    setActiveJob({ status: "QUEUED", currentStage: "QUEUED", progressPct: 5 });

    try {
      const details = JSON.stringify(form);
      if (savedGenerationTrip.current?.details !== details) {
        const trip = await saveTripRecord("PLANNING");
        savedGenerationTrip.current = { id: trip.id, details };
      }
      const tripId = savedGenerationTrip.current.id;
      const { data } = await apiRequest(`/api/v1/trips/${tripId}/itinerary/generate`, {
        method: "POST",
        body: JSON.stringify({}),
      });

      if (data?.job?.id) {
        setActiveJob(data.job);
        if (data.job.status !== "COMPLETED") {
          await pollGenerationJob(data.job.id);
        }
      }

      savedGenerationTrip.current = null;
      resetWizard();
      toast.success("Your itinerary is ready.");
      router.push(`/trips/${tripId}/itinerary`);
    } catch (err) {
      const message = err.message || "Could not generate the itinerary.";
      setGenerationError(err.requestId ? `${message} Reference ${err.requestId}` : message);
      toast.error(message);
    } finally {
      setGenerating(false);
    }
  }

  if (userId && ownerId !== userId) {
    return <p role="status" className="py-10 text-center text-muted-foreground">Loading your trip planner…</p>;
  }

  const progressPct = Math.round((step / STEPS.length) * 100);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-4 rounded-xl border border-border bg-card bg-atlas-grid p-4 shadow-soft sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-hindi text-xs text-primary">
              पड़ाव {step} / {STEPS.length} · Journey Milestone
            </p>
            <h1 className="font-editorial text-2xl font-bold sm:text-3xl">{STEPS[step - 1].title}</h1>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              resetWizard();
              savedGenerationTrip.current = null;
              toast.info("Wizard reset to defaults");
            }}
            className="gap-1.5 text-muted-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        </div>
        <Progress value={progressPct} />
        <div className="no-scrollbar relative flex gap-2 overflow-x-auto pb-1 md:grid md:grid-cols-5 md:overflow-visible">
          {STEPS.map((s) => {
            const done = s.id < step;
            const current = s.id === step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => (s.id < step ? setStep(s.id) : null)}
                className={cn(
                  "flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition-all",
                  current
                    ? "border-primary bg-primary/12 font-semibold text-primary shadow-xs"
                    : done
                      ? "border-secondary/45 bg-secondary/10 text-secondary hover:bg-secondary/15"
                      : "border-border bg-card/80 text-muted-foreground"
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                    current
                      ? "bg-primary text-primary-foreground"
                      : done
                        ? "bg-secondary text-secondary-foreground"
                        : "bg-muted text-muted-foreground"
                  )}
                >
                  {done ? <Check className="h-3 w-3" /> : s.id}
                </span>
                <span className="truncate">{s.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4" />
        <CardContent className="space-y-6">
          {step === 1 && (
            <WizardStepBasics
              form={form}
              updateForm={updateForm}
              durationDays={durationDays}
              totalTravellers={totalTravellers}
            />
          )}

          {step === 2 && (
            <WizardStepBudgetTransit
              form={form}
              updateForm={updateForm}
              toggleArrayField={toggleArrayField}
              totalGroupBudget={totalGroupBudget}
              perPersonBudget={perPersonBudget}
              totalTravellers={totalTravellers}
            />
          )}

          {step === 3 && <WizardStepInterests form={form} toggleArrayField={toggleArrayField} />}

          {step === 4 && (
            <WizardStepPersonalization
              form={form}
              updateForm={updateForm}
              toggleArrayField={toggleArrayField}
            />
          )}

          {step === 5 && (
            <WizardStepReview
              form={form}
              updateForm={updateForm}
              durationDays={durationDays}
              totalGroupBudget={totalGroupBudget}
              perPersonBudget={perPersonBudget}
              setStep={setStep}
              generating={generating}
              activeJob={activeJob}
              generationError={generationError}
              onCancelGeneration={handleCancelGeneration}
              cancellingGeneration={cancellingGeneration}
            />
          )}
        </CardContent>
      </Card>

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
          {step === 5 ? (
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
