"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BedDouble,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Download,
  ExternalLink,
  FileDown,
  GripVertical,
  History,
  Info,
  Loader2,
  Lock,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Printer,
  Radio,
  Redo2,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Train,
  Trash2,
  Undo2,
  Unlock,
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TripMap } from "@/components/maps/trip-map";
import { TripCostEstimate } from "@/components/budget/trip-cost-estimate";
import { WeatherWidget } from "@/components/weather/weather-widget";
import { EmptyState } from "@/components/empty-state";
import { AlternativesDialog } from "@/features/itinerary/components/alternatives-dialog";
import { getTripTimingError } from "@/lib/trip-timing";
import { ArrivalDepartureBox } from "@/features/trips/components/arrival-departure-box";
import { apiRequest } from "@/lib/api-client";
import { detectItineraryConflicts } from "@/lib/ai/schemas";
import { downloadItineraryPdf } from "@/lib/export-pdf";
import { formatMoney } from "@/lib/money";
import { useTripRealtime } from "@/lib/use-trip-realtime";
import { cn } from "@/lib/utils";

function SortableActivityCard({
  activity,
  transferFareMinor,
  index,
  totalInDay,
  allDays,
  canEdit,
  isSelected,
  onSelect,
  onEdit,
  onDelete,
  onToggleComplete,
  onToggleLock,
  onMoveToDay,
  onKeyboardReorder,
}) {
  const unknownPrice = Number(activity.estimatedCost) === 0 &&
    (/unknown|unless verified/i.test(activity.costBasis || "") ||
      (!activity.costBasis && !["FOOD", "ACCOMMODATION", "TRANSPORTATION"].includes(activity.activityType)));
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: activity.id,
    disabled: !canEdit,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const googleMapsUrl =
    activity.latitude != null && activity.longitude != null
      ? `https://www.google.com/maps/search/?api=1&query=${activity.latitude},${activity.longitude}`
      : activity.locationName
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(activity.address || activity.locationName)}`
        : null;
  const alternatives = Array.isArray(activity.alternatives) ? activity.alternatives : [];

  return (
    <div
      id={`activity-card-${activity.id}`}
      ref={setNodeRef}
      style={style}
      onClick={() => onSelect && onSelect(activity)}
      className={cn(
        "group relative print-break-inside-avoid cursor-pointer rounded-xl border border-border bg-background/75 p-4 shadow-xs transition-all hover:border-primary/45",
        isDragging && "z-20 opacity-85 shadow-lg ring-2 ring-primary",
        isSelected && "border-primary ring-2 ring-primary/30",
        activity.isCompleted && "opacity-75"
      )}
    >
      {activity.travelTimeFromPrevMin > 0 && (
        <div className="mb-2.5 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-border/70 bg-muted/45 px-2.5 py-1 text-[11px] text-muted-foreground">
          <Navigation className="h-3 w-3 text-primary" />
          <span>
            {activity.transportationMode?.toLowerCase().replaceAll("_", " ") || "Transfer"}
            {" · ~"}{activity.travelTimeFromPrevMin} min
            {activity.distanceFromPrevKm > 0 && ` · ~${activity.distanceFromPrevKm} km`}
            {transferFareMinor != null && ` · ${formatMoney(transferFareMinor / 100, activity.currency)} est.`}
          </span>
        </div>
      )}
      <div className="flex items-start gap-3">
        <div className="flex flex-col items-center gap-1 pt-0.5">
          <span
            aria-hidden="true"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-card text-[11px] font-bold tabular-nums text-primary"
          >
            {index + 1}
          </span>
          {canEdit && (
            <div className="flex flex-col items-center gap-0.5 pt-1" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                {...attributes}
                {...listeners}
                aria-label="Drag to reorder activity"
                className="cursor-grab text-muted-foreground hover:text-foreground active:cursor-grabbing"
              >
                <GripVertical className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={index === 0}
                onClick={() => onKeyboardReorder && onKeyboardReorder(activity.dayId, index, index - 1)}
                aria-label="Move activity up"
                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-25"
              >
                <ArrowUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={index === totalInDay - 1}
                onClick={() => onKeyboardReorder && onKeyboardReorder(activity.dayId, index, index + 1)}
                aria-label="Move activity down"
                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-25"
              >
                <ArrowDown className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className="gap-1 text-[10px]">
                  {activity.activityType === "FOOD" && <Utensils className="h-2.5 w-2.5" />}
                  {activity.activityType === "ACCOMMODATION" && <BedDouble className="h-2.5 w-2.5" />}
                  {activity.activityType === "TRANSPORTATION" && <Train className="h-2.5 w-2.5" />}
                  {activity.timeSlot}
                </Badge>
                {activity.priority === "MUST_VISIT" && (
                  <Badge variant="default" className="text-[10px]">
                    Must Visit
                  </Badge>
                )}
                {activity.startTime && (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {activity.startTime}–{activity.endTime || ""} ({activity.durationMinutes}m)
                  </span>
                )}
                {activity.delayMinutes > 0 && (
                  <Badge variant="destructive" className="text-[10px]">
                    +{activity.delayMinutes}m shifted
                  </Badge>
                )}
                <Badge
                  variant={
                    activity.verificationStatus === "VERIFIED"
                      ? "success"
                      : activity.verificationStatus === "UNAVAILABLE"
                        ? "muted"
                        : "accent"
                  }
                  className="text-[10px]"
                >
                  {activity.verificationStatus === "VERIFIED" ? (
                    <ShieldCheck className="h-2.5 w-2.5" />
                  ) : (
                    <Info className="h-2.5 w-2.5" />
                  )}
                  {activity.verificationStatus}
                </Badge>
                {activity.bookingRequired && (
                  <Badge variant="outline" className="border-amber-500/40 text-[10px] text-amber-700 dark:text-amber-300">
                    Book ahead
                  </Badge>
                )}
                {activity.queueTimeMin > 0 && (
                  <Badge variant="secondary" className="text-[10px]">
                    ~{activity.queueTimeMin}m queue
                  </Badge>
                )}
                {activity.isLocked && (
                  <Badge variant="secondary" className="text-[10px]">
                    <Lock className="h-2.5 w-2.5" />
                    Locked
                  </Badge>
                )}
              </div>

              <h4
                className={cn(
                  "font-display text-base font-semibold text-foreground",
                  activity.isCompleted && "line-through"
                )}
              >
                {activity.title}
              </h4>
            </div>

            <div className="text-right">
              <div className="font-display text-sm font-bold text-primary">
                {unknownPrice ? "Check price" : formatMoney(activity.estimatedCost, activity.currency)}
              </div>
              {activity.costBasis && (
                <div className="text-[10px] text-muted-foreground">{activity.costBasis}</div>
              )}
            </div>
          </div>

          {activity.description && (
            <p className="text-sm leading-relaxed text-muted-foreground">{activity.description}</p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              {activity.locationName}
              {activity.address && activity.address !== activity.locationName ? ` — ${activity.address}` : ""}
            </span>
            {activity.openingHours && <span>Hours: {activity.openingHours}</span>}
            {activity.isIndoor && <span className="text-emerald-700 dark:text-emerald-300">Indoor option</span>}
          </div>

          {alternatives.length > 0 && (
            <div className="rounded-lg border border-border/70 bg-muted/35 px-3 py-2 text-xs">
              <span className="font-medium text-foreground">Backup alternatives: </span>
              <span className="text-muted-foreground">
                {alternatives.map((alt) => `${alt.title} (${alt.reason})`).join(" · ")}
              </span>
            </div>
          )}

          {activity.notes && (
            <div className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-foreground">
              <strong>Note:</strong> {activity.notes}
            </div>
          )}

          {/* Action toolbar */}
          <div className="flex flex-col gap-2.5 border-t border-border/60 pt-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {canEdit && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant={activity.isCompleted ? "secondary" : "ghost"}
                    onClick={() => onToggleComplete(activity)}
                    className="h-8 gap-1 px-2.5 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {activity.isCompleted ? "Completed" : "Mark Done"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={activity.isLocked ? "secondary" : "ghost"}
                    onClick={() => onToggleLock(activity)}
                    className="h-8 gap-1 px-2.5 text-xs"
                  >
                    {activity.isLocked ? (
                      <Lock className="h-3.5 w-3.5" />
                    ) : (
                      <Unlock className="h-3.5 w-3.5" />
                    )}
                    {activity.isLocked ? "Locked" : "Lock"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onEdit(activity)}
                    className="h-8 gap-1 px-2.5 text-xs"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onDelete(activity)}
                    aria-label="Delete activity"
                    className="h-8 gap-1 px-2.5 text-xs text-destructive hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </>
              )}

              {activity.bookingUrl && (
                <a
                  href={activity.bookingUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex h-8 items-center gap-1 px-2 text-xs font-medium text-primary hover:underline"
                >
                  Website <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {googleMapsUrl && (
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex h-8 items-center gap-1 px-2 text-xs font-medium text-secondary hover:underline"
                >
                  Navigate <Navigation className="h-3 w-3" />
                </a>
              )}
            </div>

            {canEdit && allDays.length > 1 && (
              <Select
                value={activity.dayId}
                onValueChange={(targetDayId) => onMoveToDay(activity, targetDayId)}
              >
                <SelectTrigger className="h-8 min-h-[34px] w-full text-xs sm:w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {allDays.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      Day {d.dayNumber}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function formatTravelDate(value, timezone) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone || "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(new Date(value));
}

export function ItineraryWorkspace({
  trip,
  initialDays,
  budgetSummary,
  planningNotes = [],
  accommodations = [],
  transportSegments = [],
  canEdit,
  currentUser,
}) {
  const router = useRouter();
  const [days, setDays] = useState(initialDays);
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [selectedActivityId, setSelectedActivityId] = useState(null);
  const [alternativesDayId, setAlternativesDayId] = useState(null);
  const [expandedDays, setExpandedDays] = useState(() =>
    new Set(initialDays.map((d) => d.dayNumber))
  );
  const [selectedMapDay, setSelectedMapDay] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [regeneratingDay, setRegeneratingDay] = useState(null);
  const [prepareDialogOpen, setPrepareDialogOpen] = useState(false);
  const [originDepartureTime, setOriginDepartureTime] = useState(trip.originDepartureTime || "");
  const [arrivalDate, setArrivalDate] = useState(trip.arrivalDate || "");
  const [requiredReturnDate, setRequiredReturnDate] = useState(trip.requiredReturnDate || "");
  const [arrivalTime, setArrivalTime] = useState(trip.arrivalTime || "");
  const [departureTime, setDepartureTime] = useState(trip.departureTime || "");
  const [requiredReturnTime, setRequiredReturnTime] = useState(trip.requiredReturnTime || "");
  const [liveModeOpen, setLiveModeOpen] = useState(false);
  const [delayBusy, setDelayBusy] = useState(false);
  const [quickPrompt, setQuickPrompt] = useState("");
  const [quickAiBusy, setQuickAiBusy] = useState(false);
  const [quickProposal, setQuickProposal] = useState(null);

  const startDate = trip.localStartDate || (trip.startDate ? new Date(trip.startDate).toISOString().slice(0, 10) : "");
  const endDate = trip.localEndDate || (trip.endDate ? new Date(trip.endDate).toISOString().slice(0, 10) : "");
  const timingIssue = getTripTimingError({
    startDate, endDate, arrivalDate, originDepartureTime, arrivalTime, departureTime,
    requiredReturnDate, requiredReturnTime, isRoundTrip: trip.isRoundTrip,
  });

  // Dialog states
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState(null);
  const [targetDayId, setTargetDayId] = useState(initialDays[0]?.id || "");
  const [formState, setFormState] = useState({
    title: "",
    locationName: "",
    description: "",
    startTime: "10:00",
    endTime: "11:30",
    durationMinutes: 90,
    estimatedCost: 0,
    transportationMode: "WALKING",
    notes: "",
  });
  const [savingActivity, setSavingActivity] = useState(false);

  // Versions & Share
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versions, setVersions] = useState([]);
  const [loadingVersions, setLoadingVersions] = useState(false);

  const { onlineMembers } = useTripRealtime(trip.id, currentUser, (eventName) => {
    if (eventName === "itinerary.updated") {
      toast.info("A collaborator updated the itinerary — refreshing.");
      router.refresh();
    }
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const conflicts = useMemo(
    () => detectItineraryConflicts(days, Number(trip.totalBudget)),
    [days, trip.totalBudget]
  );

  function toggleDay(dayNumber) {
    setExpandedDays((prev) => {
      const next = new Set(prev);
      if (next.has(dayNumber)) next.delete(dayNumber);
      else next.add(dayNumber);
      return next;
    });
  }

  async function pollGenerationJob(jobId) {
    const deadline = Date.now() + 300_000;
    while (Date.now() < deadline) {
      const { data } = await apiRequest(`/api/v1/generation-jobs/${jobId}`);
      if (data.job?.status === "COMPLETED") return data.job;
      if (data.job?.status === "FAILED") {
        throw new Error(data.job.errorMessage || "Generation failed.");
      }
      if (data.job?.status === "CANCELLED") {
        throw new Error("Generation job was cancelled.");
      }
      await new Promise((r) => setTimeout(r, 900));
    }
    throw new Error("Generation job timed out.");
  }

  async function refreshItineraryFromV1() {
    const { data } = await apiRequest(`/api/v1/trips/${trip.id}/itinerary`);
    setDays(
      (data.days || []).map((d) => ({
        ...d,
        estimatedCost: Number(d.estimatedCost),
        activities: (d.activities || []).map((a) => ({
          ...a,
          estimatedCost: Number(a.estimatedCost),
        })),
      }))
    );
    setExpandedDays(new Set((data.days || []).map((d) => d.dayNumber)));
  }

  async function handleGenerateFull() {
    if (timingIssue) {
      toast.error(timingIssue.message);
      return;
    }
    setPrepareDialogOpen(false);
    setGenerating(true);
    try {
      const { data } = await apiRequest(`/api/v1/trips/${trip.id}/itinerary/generate`, {
        method: "POST",
        body: JSON.stringify({
          originDepartureTime: originDepartureTime || null,
          arrivalDate: arrivalDate || null,
          arrivalTime: arrivalTime || null,
          departureTime: departureTime || null,
          requiredReturnDate: trip.isRoundTrip === false ? null : requiredReturnDate || null,
          requiredReturnTime: trip.isRoundTrip === false ? null : requiredReturnTime || null,
        }),
      });
      if (!data?.job?.id) throw new Error("Generation did not return a job. Try again.");
      if (data.job.status !== "COMPLETED") {
        await pollGenerationJob(data.job.id);
      }
      await refreshItineraryFromV1();
      toast.success("Itinerary and cost estimates generated.");
      router.refresh();
    } catch (err) {
      toast.error(err.message || "Failed to generate itinerary.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleRegenerateDay(dayId, dayNumber) {
    setRegeneratingDay(dayNumber);
    try {
      const { data } = await apiRequest(
        `/api/v1/trips/${trip.id}/days/${dayId}/regenerate`,
        { method: "POST", body: JSON.stringify({}) }
      );
      if (data?.job?.id && data.job.status !== "COMPLETED") {
        await pollGenerationJob(data.job.id);
      }
      await refreshItineraryFromV1();
      toast.success(`Day ${dayNumber} regenerated!`);
      router.refresh();
    } catch (err) {
      toast.error(err.message || `Could not regenerate Day ${dayNumber}.`);
    } finally {
      setRegeneratingDay(null);
    }
  }

  function openAddModal(dayId) {
    setEditingActivity(null);
    setTargetDayId(dayId);
    setFormState({
      title: "",
      locationName: trip.destinationName,
      description: "",
      startTime: "10:00",
      endTime: "11:30",
      durationMinutes: 90,
      estimatedCost: 0,
      transportationMode: "WALKING",
      notes: "",
    });
    setActivityModalOpen(true);
  }

  function openEditModal(activity) {
    setEditingActivity(activity);
    setTargetDayId(activity.dayId);
    setFormState({
      title: activity.title,
      locationName: activity.locationName,
      description: activity.description || "",
      startTime: activity.startTime || "10:00",
      endTime: activity.endTime || "11:30",
      durationMinutes: activity.durationMinutes || 90,
      estimatedCost: Number(activity.estimatedCost || 0),
      transportationMode: activity.transportationMode || "WALKING",
      notes: activity.notes || "",
    });
    setActivityModalOpen(true);
  }

  async function saveActivityForm(e) {
    e.preventDefault();
    setSavingActivity(true);
    try {
      if (editingActivity) {
        const res = await fetch(`/api/trips/${trip.id}/activities/${editingActivity.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...formState,
            durationMinutes: Number(formState.durationMinutes),
            estimatedCost: Number(formState.estimatedCost),
            expectedVersion: editingActivity.version,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || "Update failed.");
          return;
        }
        const updated = json.data.activity;
        setDays((prev) =>
          prev.map((d) => ({
            ...d,
            activities: d.activities.map((a) => (a.id === updated.id ? updated : a)),
          }))
        );
        toast.success("Activity updated!");
      } else {
        const res = await fetch(`/api/trips/${trip.id}/activities`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dayId: targetDayId,
            ...formState,
            durationMinutes: Number(formState.durationMinutes),
            estimatedCost: Number(formState.estimatedCost),
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || "Could not add activity.");
          return;
        }
        const created = json.data.activity;
        setDays((prev) =>
          prev.map((d) =>
            d.id === targetDayId ? { ...d, activities: [...d.activities, created] } : d
          )
        );
        toast.success("Activity added!");
      }
      setActivityModalOpen(false);
      router.refresh();
    } finally {
      setSavingActivity(false);
    }
  }

  async function handleToggleComplete(activity) {
    const prevDays = days;
    setDays((curr) =>
      curr.map((d) => ({
        ...d,
        activities: d.activities.map((a) =>
          a.id === activity.id ? { ...a, isCompleted: !a.isCompleted } : a
        ),
      }))
    );

    const res = await fetch(`/api/trips/${trip.id}/activities/${activity.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isCompleted: !activity.isCompleted }),
    });
    if (!res.ok) {
      setDays(prevDays);
      toast.error("Failed to update status.");
    }
  }

  async function handleToggleLock(activity) {
    const prevDays = days;
    setDays((curr) =>
      curr.map((d) => ({
        ...d,
        activities: d.activities.map((a) =>
          a.id === activity.id ? { ...a, isLocked: !a.isLocked } : a
        ),
      }))
    );

    const res = await fetch(`/api/trips/${trip.id}/activities/${activity.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isLocked: !activity.isLocked }),
    });
    if (!res.ok) {
      setDays(prevDays);
      toast.error("Failed to toggle lock.");
    } else {
      toast.success(!activity.isLocked ? "Activity locked from auto-reorder" : "Activity unlocked");
    }
  }

  async function handleDeleteActivity(activity) {
    if (!window.confirm(`Remove "${activity.title}"?`)) return;
    const prevDays = days;
    setDays((curr) =>
      curr.map((d) => ({
        ...d,
        activities: d.activities.filter((a) => a.id !== activity.id),
      }))
    );

    const res = await fetch(`/api/trips/${trip.id}/activities/${activity.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setDays(prevDays);
      toast.error("Could not delete activity.");
    } else {
      toast.success("Activity removed.");
      router.refresh();
    }
  }

  async function handleMoveToDay(activity, newDayId) {
    if (activity.dayId === newDayId) return;
    const prevDays = days;
    const targetDay = days.find((d) => d.id === newDayId);
    if (!targetDay) return;

    setDays((curr) =>
      curr.map((d) => {
        if (d.id === activity.dayId) {
          return { ...d, activities: d.activities.filter((a) => a.id !== activity.id) };
        }
        if (d.id === newDayId) {
          return {
            ...d,
            activities: [...d.activities, { ...activity, dayId: newDayId }],
          };
        }
        return d;
      })
    );

    try {
      await apiRequest(`/api/v1/trips/${trip.id}/activities/reorder`, {
        method: "POST",
        body: JSON.stringify({
          dayId: activity.dayId,
          targetDayId: newDayId,
          activityId: activity.id,
          orderedActivityIds: [...targetDay.activities.map((a) => a.id), activity.id],
        }),
      });
      toast.success(`Moved to Day ${targetDay.dayNumber}`);
      router.refresh();
    } catch {
      setDays(prevDays);
      toast.error("Could not move activity.");
    }
  }

  function recordSnapshot(nextDays) {
    setUndoStack((prev) => [...prev.slice(-9), days]);
    setRedoStack([]);
    setDays(nextDays);
  }

  async function syncDayOrderToServer(dayId, orderedActivities) {
    await apiRequest(`/api/v1/trips/${trip.id}/activities/reorder`, {
      method: "POST",
      body: JSON.stringify({
        dayId,
        orderedActivityIds: orderedActivities.map((a) => a.id),
      }),
    });
  }

  async function handleKeyboardReorder(dayId, fromIdx, toIdx) {
    const day = days.find((d) => d.id === dayId);
    if (!day || toIdx < 0 || toIdx >= day.activities.length) return;
    const reordered = arrayMove(day.activities, fromIdx, toIdx).map((a, idx) => ({
      ...a,
      sortOrder: idx,
    }));
    const prevDays = days;
    recordSnapshot(days.map((d) => (d.id === dayId ? { ...d, activities: reordered } : d)));
    try {
      await syncDayOrderToServer(dayId, reordered);
    } catch {
      setDays(prevDays);
      toast.error("Failed to persist activity order.");
    }
  }

  async function handleUndo() {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, days]);
    setDays(previous);
    for (const day of previous) {
      if (day.activities.length > 0) {
        await syncDayOrderToServer(day.id, day.activities).catch(() => { });
      }
    }
    toast.info("Reverted last reorder change");
  }

  async function handleRedo() {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, days]);
    setDays(next);
    for (const day of next) {
      if (day.activities.length > 0) {
        await syncDayOrderToServer(day.id, day.activities).catch(() => { });
      }
    }
    toast.info("Reapplied reorder change");
  }

  async function handleDragEnd(dayId, event) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const day = days.find((d) => d.id === dayId);
    if (!day) return;

    const oldIndex = day.activities.findIndex((a) => a.id === active.id);
    const newIndex = day.activities.findIndex((a) => a.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(day.activities, oldIndex, newIndex).map((a, idx) => ({
      ...a,
      sortOrder: idx,
    }));

    const prevDays = days;
    recordSnapshot(days.map((d) => (d.id === dayId ? { ...d, activities: reordered } : d)));

    try {
      await syncDayOrderToServer(dayId, reordered);
    } catch {
      setDays(prevDays);
      toast.error("Failed to persist new order.");
    }
  }

  async function openVersionsDialog() {
    setVersionsOpen(true);
    setLoadingVersions(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}/versions`);
      const json = await res.json();
      setVersions(json?.data?.versions || []);
    } finally {
      setLoadingVersions(false);
    }
  }

  async function handleRestoreVersion(versionId) {
    try {
      await apiRequest(`/api/v1/trips/${trip.id}/itinerary/restore`, {
        method: "POST",
        body: JSON.stringify({ versionId }),
      });
      await refreshItineraryFromV1();
      toast.success("Itinerary restored!");
      setVersionsOpen(false);
      router.refresh();
    } catch {
      toast.error("Could not restore itinerary snapshot.");
    }
  }

  async function handleQuickDelayShift(dayId, delayMinutes) {
    if (!dayId) return;
    setDelayBusy(true);
    try {
      await apiRequest(`/api/v1/trips/${trip.id}/itinerary/delay`, {
        method: "POST",
        body: JSON.stringify({
          dayId,
          delayMinutes,
          reason: "Live trip delay adjustment",
        }),
      });
      await refreshItineraryFromV1();
      toast.success(`Upcoming stops shifted forward by +${delayMinutes} minutes.`);
      router.refresh();
    } catch (err) {
      toast.error(err.message || "Could not shift schedule.");
    } finally {
      setDelayBusy(false);
    }
  }

  async function handleQuickAiSubmit(e) {
    e.preventDefault();
    if (!quickPrompt.trim()) return;
    setQuickAiBusy(true);
    try {
      const { data } = await apiRequest("/api/assistant/chat", {
        method: "POST",
        body: JSON.stringify({ tripId: trip.id, message: quickPrompt.trim() }),
      });
      const msg = data?.assistantMessage;
      if (msg?.proposedAction && msg?.id) {
        setQuickProposal({
          messageId: msg.id,
          content: msg.content,
          action: msg.proposedAction,
        });
      } else {
        toast.info(msg?.content || "Assistant replied without schedule mutations.");
      }
      setQuickPrompt("");
    } catch (err) {
      toast.error(err.message || "Assistant request failed.");
    } finally {
      setQuickAiBusy(false);
    }
  }

  async function handleApplyQuickProposal(decision) {
    if (!quickProposal?.messageId) return;
    setQuickAiBusy(true);
    try {
      await apiRequest(`/api/assistant/proposals/${quickProposal.messageId}/apply`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      setQuickProposal(null);
      if (decision === "CONFIRM") {
        await refreshItineraryFromV1();
        toast.success("Schedule updated cleanly.");
        router.refresh();
      }
    } catch (err) {
      toast.error(err.message || "Could not apply proposed change.");
    } finally {
      setQuickAiBusy(false);
    }
  }

  async function handleQuickShare() {
    const res = await fetch(`/api/trips/${trip.id}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: true }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || "Could not create share link.");
      return;
    }
    const url = `${window.location.origin}/share/${json.data.shareToken}`;
    await navigator.clipboard.writeText(url);
    toast.success("Read-only itinerary link copied to clipboard!");
  }

  const activeDayForLive =
    days.find((d) => d.dayNumber === selectedMapDay) ||
    days.find((d) => d.activities?.some((a) => !a.isCompleted)) ||
    days[0] ||
    null;
  const nextUpActivity = activeDayForLive?.activities?.find((a) => !a.isCompleted) || null;

  const timelinePanel = (
    <div className="space-y-4">
      {/* Door-to-Door Logistics & Return Deadline Bar */}
      {days.length > 0 && (
        <div className="rounded-xl border border-border/80 bg-card/70 p-4 text-xs shadow-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 font-semibold text-foreground">
              <span>{trip.originName}</span>
              <ArrowRight className="h-3.5 w-3.5 text-primary" />
              <span>{trip.destinationName}</span>
              {trip.isRoundTrip !== false && (
                <>
                  <ArrowRight className="h-3.5 w-3.5 text-primary" />
                  <span>{trip.returnLocationName || trip.originName}</span>
                </>
              )}
            </div>
            {(trip.requiredReturnTime || departureTime) && (
              <Badge variant="outline" className="gap-1 text-[11px]">
                <Clock className="h-3 w-3 text-secondary" />
                {trip.requiredReturnTime
                  ? `Return deadline: ${trip.requiredReturnDate || ""} ${trip.requiredReturnTime}`
                  : `Departure: ${departureTime}`}
              </Badge>
            )}
          </div>

          {transportSegments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {transportSegments.map((seg) => (
                <div
                  key={seg.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[11px]"
                >
                  <Train className="h-3 w-3 text-primary" />
                  <span className="font-medium">{seg.legType === "OUTBOUND" ? "Outbound" : seg.legType === "RETURN" ? "Return" : "Local"}</span>
                  <span>
                    {seg.mode} · {seg.isConfirmed ? "Confirmed" : "Estimate"}
                    {seg.departAtUtc && " · " + formatTravelDate(seg.departAtUtc, seg.timezone || trip.timezone)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {(planningNotes.length > 0 || trip.assumptions?.length > 0) && (
            <details className="space-y-2 border-t border-border/60 pt-2 text-muted-foreground">
              <summary className="cursor-pointer font-medium text-foreground">Planning notes and estimates</summary>
              <ul className="list-disc space-y-1 pl-4">
                {[...(trip.assumptions || []), ...planningNotes].map((note, idx) => <li key={idx}>{note}</li>)}
              </ul>
            </details>
          )}
        </div>
      )}

      {/* Active Trip Live Mode & Quick Re-plan */}
      {liveModeOpen && days.length > 0 && (
        <div className="no-print space-y-3 rounded-xl border border-primary/30 bg-primary/[0.04] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Radio className="h-4 w-4 text-emerald-600 animate-pulse" />
              <span>Active Trip Live Mode — Day {activeDayForLive?.dayNumber}</span>
            </div>
            {canEdit && activeDayForLive && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">Running late?</span>
                {[30, 60, 120].map((mins) => (
                  <Button
                    key={mins}
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={delayBusy}
                    onClick={() => handleQuickDelayShift(activeDayForLive.id, mins)}
                    className="h-7 px-2 text-xs"
                  >
                    +{mins}m
                  </Button>
                ))}
              </div>
            )}
          </div>
          {nextUpActivity && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs">
              <div>
                <span className="font-semibold text-primary">Up Next: </span>
                <span className="font-medium text-foreground">{nextUpActivity.title}</span>
                <span className="text-muted-foreground">
                  {" "}({nextUpActivity.startTime || "Flexible"} at {nextUpActivity.locationName})
                </span>
              </div>
              {canEdit && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => handleToggleComplete(nextUpActivity)}
                  className="h-7 gap-1 text-xs"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  Mark Done
                </Button>
              )}
            </div>
          )}
          {canEdit && (
            <form onSubmit={handleQuickAiSubmit} className="flex gap-2">
              <Input
                placeholder='Ask AI to re-plan (e.g. "running 2 hours late", "swap Day 2 and Day 3", "use trains")...'
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
                disabled={quickAiBusy}
                className="h-9 bg-background text-xs"
              />
              <Button type="submit" size="sm" disabled={quickAiBusy || !quickPrompt.trim()} className="h-9 gap-1.5">
                {quickAiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Adjust
              </Button>
            </form>
          )}
          {quickProposal && (
            <div className="space-y-2 rounded-lg border border-primary/35 bg-background p-3 text-xs">
              <p className="font-medium text-foreground">{quickProposal.action.summary}</p>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" onClick={() => handleApplyQuickProposal("CONFIRM")} disabled={quickAiBusy} className="h-7 text-xs">
                  Apply Change
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => handleApplyQuickProposal("DISMISS")} disabled={quickAiBusy} className="h-7 text-xs">
                  Dismiss
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Conflicts Banner */}
      {conflicts.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4" />
            Schedule &amp; Budget Checks ({conflicts.length})
          </div>
          {conflicts.map((c, idx) => (
            <p key={idx}>• {c.message}</p>
          ))}
        </div>
      )}

      {days.length === 0 ? (
        <div className="space-y-4">
          {canEdit && (
            <ArrivalDepartureBox
              originDepartureId="workspace-empty-origin-departure"
              arrivalId="workspace-empty-arrival"
              departureId="workspace-empty-departure"
              requiredReturnDateId="workspace-empty-return-date"
              requiredReturnTimeId="workspace-empty-return-time"
              originDepartureTime={originDepartureTime}
              arrivalDate={arrivalDate}
              arrivalTime={arrivalTime}
              departureTime={departureTime}
              requiredReturnDate={requiredReturnDate}
              requiredReturnTime={requiredReturnTime}
              onOriginDepartureChange={setOriginDepartureTime}
              onArrivalDateChange={setArrivalDate}
              onArrivalChange={setArrivalTime}
              onDepartureChange={setDepartureTime}
              onRequiredReturnDateChange={setRequiredReturnDate}
              onRequiredReturnTimeChange={setRequiredReturnTime}
              startDate={startDate}
              endDate={endDate}
              isRoundTrip={trip.isRoundTrip}
              timezone={trip.timezone}
              disabled={generating}
            />
          )}
          <EmptyState
            icon={Sparkles}
            title="No itinerary generated yet"
            description="Generate a day-by-day plan with places to explore, transfer times and a group budget."
            action={
              canEdit && (
                <Button onClick={handleGenerateFull} disabled={generating} className="gap-2">
                  {generating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Generate AI Itinerary
                </Button>
              )
            }
          />
        </div>
      ) : (
        days.map((day) => {
          const isExpanded = expandedDays.has(day.dayNumber);
          const costs = budgetSummary?.dailyCosts.find((item) => item.dayNumber === day.dayNumber);
          const transferFares = new Map(costs?.transfers.map((leg) => [leg.activityId, leg.fareMinor]));
          const dailyEstimate = costs ? costs.totalMinor / 100 : day.estimatedCost;
          return (
            <div key={day.id} className="rounded-2xl border border-border/80 bg-card shadow-soft">
              <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => toggleDay(day.dayNumber)}
                  className="flex flex-1 items-start gap-2.5 text-left sm:items-center"
                >
                  {isExpanded ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-base font-bold">
                        Day {day.dayNumber} · {day.title?.replace(/^Day\s+\d+\s*[:·–-]\s*/i, "")}
                      </span>
                      {day.isOptimized && <Badge variant="success">Optimized</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {new Date(day.date).toLocaleDateString("en-US", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        timeZone: "UTC",
                      })}{" "}
                      · {formatMoney(dailyEstimate, trip.currency)} est. · {day.activities.length} planned stops
                      {day.routeDurationMin > 0 && ` · ~${day.routeDurationMin} min between stops`}
                    </p>
                  </div>
                </button>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={selectedMapDay === day.dayNumber ? "secondary" : "ghost"}
                    onClick={() =>
                      setSelectedMapDay((prev) =>
                        prev === day.dayNumber ? null : day.dayNumber
                      )
                    }
                    className="h-8 text-xs"
                  >
                    Map
                  </Button>
                  {canEdit && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openAddModal(day.id)}
                        className="h-8 gap-1 text-xs"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setAlternativesDayId(day.id)}
                        className="h-8 gap-1 text-xs"
                      >
                        <Compass className="h-3.5 w-3.5" />
                        Alternatives
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRegenerateDay(day.id, day.dayNumber)}
                        disabled={regeneratingDay === day.dayNumber}
                        className="h-8 gap-1 text-xs"
                      >
                        {regeneratingDay === day.dayNumber ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        Regen Day
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {isExpanded && (
                <div className="space-y-3 p-4">
                  {day.description && <p className="text-sm leading-relaxed text-muted-foreground">{day.description}</p>}
                  {costs && (
                    <dl className="grid grid-cols-3 gap-3 rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-xs">
                      {[
                        ["Visits", costs.activitiesMinor],
                        ["Meals", costs.foodMinor],
                        ["Local travel", costs.localTransportMinor],
                      ].map(([label, minor]) => (
                        <div key={label}>
                          <dt className="text-muted-foreground">{label}</dt>
                          <dd className="mt-0.5 font-semibold tabular-nums">{formatMoney(minor / 100, trip.currency)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={(event) => handleDragEnd(day.id, event)}
                  >
                    <SortableContext
                      items={day.activities.map((a) => a.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      {day.activities.map((act, idx) => (
                        <SortableActivityCard
                          key={act.id}
                          activity={act}
                          transferFareMinor={transferFares.get(act.id)}
                          index={idx}
                          totalInDay={day.activities.length}
                          allDays={days}
                          canEdit={canEdit}
                          isSelected={selectedActivityId === act.id}
                          onSelect={(a) => {
                            setSelectedActivityId(a.id);
                            setSelectedMapDay(day.dayNumber);
                          }}
                          onEdit={openEditModal}
                          onDelete={handleDeleteActivity}
                          onToggleComplete={handleToggleComplete}
                          onToggleLock={handleToggleLock}
                          onMoveToDay={handleMoveToDay}
                          onKeyboardReorder={handleKeyboardReorder}
                        />
                      ))}
                    </SortableContext>
                  </DndContext>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );

  const mapPanel = (
    <div className="space-y-4 lg:sticky lg:top-24">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          {selectedMapDay ? `Showing Day ${selectedMapDay} stops` : "Showing all itinerary days"}
        </span>
        {selectedMapDay && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setSelectedMapDay(null)}
            className="h-7 text-xs"
          >
            Show All Days
          </Button>
        )}
      </div>
      <TripMap
        destinationLat={trip.destinationLat}
        destinationLng={trip.destinationLng}
        destinationName={trip.destinationName}
        days={days}
        accommodations={accommodations}
        selectedDayNumber={selectedMapDay}
        selectedActivityId={selectedActivityId}
        onSelectActivity={(act) => {
          setSelectedActivityId(act.id);
          const el = document.getElementById(`activity-card-${act.id}`);
          el?.scrollIntoView({ behavior: "smooth", block: "center" });
        }}
        heightClass="h-[340px] sm:h-[420px] lg:h-[460px]"
      />
      <WeatherWidget tripId={trip.id} />
    </div>
  );

  const dayRailPanel = (
    <div className="space-y-3 lg:sticky lg:top-24">
      <div className="rounded-2xl border border-border/80 bg-card p-3.5 shadow-soft">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Day Selector
        </div>
        <div className="mt-2.5 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setSelectedMapDay(null)}
            className={cn(
              "rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors",
              selectedMapDay === null
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            All Days ({days.length})
          </button>
          {days.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setSelectedMapDay(d.dayNumber);
                setExpandedDays((prev) => new Set([...prev, d.dayNumber]));
              }}
              className={cn(
                "flex items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors",
                selectedMapDay === d.dayNumber
                  ? "bg-primary/10 font-semibold text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <span>Day {d.dayNumber}</span>
              <span className="tabular-nums">{d.activities.length}</span>
            </button>
          ))}
        </div>
      </div>

      <TripCostEstimate summary={budgetSummary} />
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Top Action Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-3.5 shadow-soft sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && days.length > 0 && (
            <Button
              type="button"
              size="sm"
              onClick={() => setPrepareDialogOpen(true)}
              disabled={generating}
              className="flex-1 gap-1.5 sm:flex-none"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Regenerate All
            </Button>
          )}
          {canEdit && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                aria-label="Undo reorder"
                className="gap-1"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                aria-label="Redo reorder"
                className="gap-1"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={openVersionsDialog}
            className="flex-1 gap-1.5 sm:flex-none"
          >
            <History className="h-4 w-4" />
            Versions
          </Button>
          {onlineMembers.length > 0 && (
            <Badge variant="success" className="gap-1">
              {onlineMembers.length} live online
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {days.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant={liveModeOpen ? "default" : "outline"}
              onClick={() => setLiveModeOpen((v) => !v)}
              className="gap-1.5"
            >
              <Radio className="h-4 w-4" />
              Live Mode
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => window.print()}
            className="gap-1.5"
          >
            <Printer className="h-4 w-4" />
            Print
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => downloadItineraryPdf(trip, days, budgetSummary, transportSegments)}
            className="gap-1.5"
          >
            <FileDown className="h-4 w-4" />
            PDF
          </Button>
          <Button type="button" size="sm" variant="outline" asChild className="gap-1.5">
            <a href={`/api/trips/${trip.id}/export/ics`} download>
              <Calendar className="h-4 w-4" />
              .ICS
            </a>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleQuickShare}
            className="gap-1.5"
          >
            <Share2 className="h-4 w-4" />
            Share
          </Button>
        </div>
      </div>

      {/* Desktop 3-Pane Split Screen */}
      <div className="hidden gap-5 lg:grid lg:grid-cols-12">
        <div className="lg:col-span-2">{dayRailPanel}</div>
        <div className="lg:col-span-6">{timelinePanel}</div>
        <div className="lg:col-span-4">{mapPanel}</div>
      </div>

      {/* Mobile Tabs */}
      <div className="lg:hidden">
        <Tabs defaultValue="itinerary">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="itinerary">Itinerary</TabsTrigger>
            <TabsTrigger value="map">Map &amp; Weather</TabsTrigger>
          </TabsList>
          <TabsContent value="itinerary">{timelinePanel}</TabsContent>
          <TabsContent value="map">{mapPanel}</TabsContent>
        </Tabs>
      </div>

      {/* Add / Edit Activity Dialog */}
      <Dialog open={activityModalOpen} onOpenChange={setActivityModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingActivity ? "Edit Activity" : "Add Custom Activity"}
            </DialogTitle>
            <DialogDescription>
              Schedule details update day costs and conflict checks automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveActivityForm} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="actTitle">Title *</Label>
              <Input
                id="actTitle"
                value={formState.title}
                onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="actLocation">Location *</Label>
              <Input
                id="actLocation"
                value={formState.locationName}
                onChange={(e) => setFormState((s) => ({ ...s, locationName: e.target.value }))}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="actStart">Start</Label>
                <Input
                  id="actStart"
                  type="time"
                  value={formState.startTime}
                  onChange={(e) => setFormState((s) => ({ ...s, startTime: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="actEnd">End</Label>
                <Input
                  id="actEnd"
                  type="time"
                  value={formState.endTime}
                  onChange={(e) => setFormState((s) => ({ ...s, endTime: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="actCost">Cost ({trip.currency})</Label>
                <Input
                  id="actCost"
                  type="number"
                  min="0"
                  value={formState.estimatedCost}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, estimatedCost: Number(e.target.value) || 0 }))
                  }
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="actNotes">Personal Notes</Label>
              <Textarea
                id="actNotes"
                rows={2}
                value={formState.notes}
                onChange={(e) => setFormState((s) => ({ ...s, notes: e.target.value }))}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActivityModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingActivity}>
                {savingActivity ? "Saving..." : "Save Activity"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Version History Dialog */}
      <Dialog open={versionsOpen} onOpenChange={setVersionsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Itinerary Version History</DialogTitle>
            <DialogDescription>
              Restore an earlier snapshot captured before AI regeneration.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {loadingVersions ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Loading versions...</p>
            ) : versions.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No prior itinerary snapshots recorded yet.
              </p>
            ) : (
              versions.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between rounded-xl border border-border p-3 text-sm"
                >
                  <div>
                    <div className="font-semibold">
                      v{v.versionNumber} — {v.label}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(v.createdAt).toLocaleString()}
                    </div>
                  </div>
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleRestoreVersion(v.id)}
                      className="gap-1"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Restore
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={prepareDialogOpen} onOpenChange={setPrepareDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Confirm Arrival &amp; Leaving Times</DialogTitle>
            <DialogDescription>
              Set when you reach the destination and when you leave before preparing the fresh itinerary.
            </DialogDescription>
          </DialogHeader>
          <ArrivalDepartureBox
            originDepartureId="regenerate-dialog-origin-departure"
            arrivalId="regenerate-dialog-arrival"
            departureId="regenerate-dialog-departure"
            requiredReturnDateId="regenerate-dialog-return-date"
            requiredReturnTimeId="regenerate-dialog-return-time"
            originDepartureTime={originDepartureTime}
            arrivalDate={arrivalDate}
            arrivalTime={arrivalTime}
            departureTime={departureTime}
            requiredReturnDate={requiredReturnDate}
            requiredReturnTime={requiredReturnTime}
            onOriginDepartureChange={setOriginDepartureTime}
            onArrivalDateChange={setArrivalDate}
            onArrivalChange={setArrivalTime}
            onDepartureChange={setDepartureTime}
            onRequiredReturnDateChange={setRequiredReturnDate}
            onRequiredReturnTimeChange={setRequiredReturnTime}
            startDate={startDate}
            endDate={endDate}
            isRoundTrip={trip.isRoundTrip}
            timezone={trip.timezone}
            disabled={generating}
          />
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setPrepareDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleGenerateFull}
              disabled={generating || Boolean(timingIssue)}
              className="gap-2"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Prepare &amp; Generate Itinerary
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlternativesDialog
        open={Boolean(alternativesDayId)}
        onOpenChange={(open) => {
          if (!open) setAlternativesDayId(null);
        }}
        tripId={trip.id}
        latitude={trip.destinationLat}
        longitude={trip.destinationLng}
        dayId={alternativesDayId}
        onActivityAdded={(act) => {
          setDays((prev) =>
            prev.map((d) =>
              d.id === act.dayId ? { ...d, activities: [...d.activities, act] } : d
            )
          );
          router.refresh();
        }}
      />
    </div>
  );
}
