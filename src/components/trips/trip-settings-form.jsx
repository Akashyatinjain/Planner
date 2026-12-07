"use client";

import { apiAction } from "@/lib/api-action";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, Link2, Loader2, Save, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrivalDepartureBox } from "@/features/trips/components/arrival-departure-box";
import { CURRENCIES, ORIGIN_LOCATION_TYPES } from "@/lib/constants";

export function TripSettingsForm({ trip, role }) {
  const router = useRouter();
  const canEdit = role === "OWNER" || role === "EDITOR";
  const isOwner = role === "OWNER";

  const [title, setTitle] = useState(trip.title);
  const [summary, setSummary] = useState(trip.summary || "");
  const [status, setStatus] = useState(trip.status);
  const [pace, setPace] = useState(trip.pace);
  const [currency, setCurrency] = useState(trip.currency);
  const [totalBudget, setTotalBudget] = useState(String(trip.totalBudget));
  const [originLocationType, setOriginLocationType] = useState(trip.originLocationType || "HOME");
  const [originName, setOriginName] = useState(trip.originName || "");
  const [returnLocationName, setReturnLocationName] = useState(trip.returnLocationName || "");
  const [startDate, setStartDate] = useState(new Date(trip.startDate).toISOString().split("T")[0]);
  const [endDate, setEndDate] = useState(new Date(trip.endDate).toISOString().split("T")[0]);
  const [originDepartureTime, setOriginDepartureTime] = useState(trip.originDepartureTime || "");
  const [arrivalDate, setArrivalDate] = useState(trip.arrivalDate || "");
  const [arrivalTime, setArrivalTime] = useState(trip.arrivalTime || "");
  const [departureTime, setDepartureTime] = useState(trip.departureTime || "");
  const [requiredReturnDate, setRequiredReturnDate] = useState(
    trip.requiredReturnDate ? new Date(trip.requiredReturnDate).toISOString().split("T")[0] : ""
  );
  const [requiredReturnTime, setRequiredReturnTime] = useState(trip.requiredReturnTime || "");
  const [saving, setSaving] = useState(false);

  const [shareEnabled, setShareEnabled] = useState(Boolean(trip.shareEnabled));
  const [shareToken, setShareToken] = useState(trip.shareToken || "");
  const [updatingShare, setUpdatingShare] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleSave(e) {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    try {
      const result = await apiAction(`/api/trips/${trip.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title,
          summary,
          status,
          pace,
          currency,
          totalBudget: Number(totalBudget),
          startDate,
          endDate,
          originLocationType,
          originName: originName.trim() || trip.originName,
          returnLocationName: returnLocationName.trim() || null,
          originDepartureTime: originDepartureTime || null,
          arrivalDate: arrivalDate || null,
          arrivalTime: arrivalTime || null,
          departureTime: departureTime || null,
          requiredReturnDate: requiredReturnDate || null,
          requiredReturnTime: requiredReturnTime || null,
          expectedVersion: trip.version,
        }),
      });
      if (!result) return;
      toast.success("Trip settings updated.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function toggleShare(enabled) {
    setUpdatingShare(true);
    try {
      const result = await apiAction(`/api/trips/${trip.id}/share`, {
        method: "POST",
        body: JSON.stringify({ enabled }),
      });
      if (!result) return;
      setShareEnabled(result.data.shareEnabled);
      setShareToken(result.data.shareToken || "");
      toast.success(
        result.data.shareEnabled ? "Read-only share link enabled." : "Share link revoked."
      );
    } finally {
      setUpdatingShare(false);
    }
  }

  async function handleDeleteTrip() {
    if (!window.confirm(`Permanently delete "${trip.title}"?`)) return;
    setDeleting(true);
    try {
      const result = await apiAction(`/api/trips/${trip.id}`, { method: "DELETE" });
      if (!result) return;
      toast.success("Trip deleted.");
      router.push("/trips");
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  const shareUrl =
    typeof window !== "undefined" && shareToken
      ? `${window.location.origin}/share/${shareToken}`
      : shareToken
        ? `/share/${shareToken}`
        : "";

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>General Trip Configuration</CardTitle>
            <CardDescription>
              {canEdit
                ? "Update trip dates, total budget, status, and summary."
                : "You have Viewer access and cannot modify trip settings."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="title">Trip Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={!canEdit}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="summary">Summary</Label>
              <Textarea
                id="summary"
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                disabled={!canEdit}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="startDate">Start Date</Label>
                <Input
                  id="startDate"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  disabled={!canEdit}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endDate">End Date</Label>
                <Input
                  id="endDate"
                  type="date"
                  min={startDate}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  disabled={!canEdit}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={status} onValueChange={setStatus} disabled={!canEdit}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DRAFT">Draft</SelectItem>
                    <SelectItem value="PLANNING">Planning</SelectItem>
                    <SelectItem value="UPCOMING">Upcoming</SelectItem>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="COMPLETED">Completed</SelectItem>
                    <SelectItem value="CANCELLED">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Pace</Label>
                <Select value={pace} onValueChange={setPace} disabled={!canEdit}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="RELAXED">Relaxed</SelectItem>
                    <SelectItem value="BALANCED">Balanced</SelectItem>
                    <SelectItem value="PACKED">Packed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="totalBudget">Total Budget</Label>
                <Input
                  id="totalBudget"
                  type="number"
                  min="1"
                  value={totalBudget}
                  onChange={(e) => setTotalBudget(e.target.value)}
                  disabled={!canEdit}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Currency</Label>
                <Select value={currency} onValueChange={setCurrency} disabled={!canEdit}>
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

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Origin Type</Label>
                <Select
                  value={originLocationType}
                  onValueChange={setOriginLocationType}
                  disabled={!canEdit}
                >
                  <SelectTrigger>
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
              <div className="space-y-1.5">
                <Label htmlFor="settings-origin-name">Starting Location</Label>
                <Input
                  id="settings-origin-name"
                  value={originName}
                  onChange={(e) => setOriginName(e.target.value)}
                  disabled={!canEdit}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="settings-return-name">Final Return Location (if different)</Label>
                <Input
                  id="settings-return-name"
                  placeholder="Same as starting location"
                  value={returnLocationName}
                  onChange={(e) => setReturnLocationName(e.target.value)}
                  disabled={!canEdit}
                />
              </div>
            </div>

            <ArrivalDepartureBox
              originDepartureId="settings-origin-departure-time"
              arrivalId="settings-arrival-time"
              departureId="settings-departure-time"
              requiredReturnDateId="settings-return-date"
              requiredReturnTimeId="settings-return-time"
              originDepartureTime={originDepartureTime}
              arrivalDate={arrivalDate}
              arrivalTime={arrivalTime}
              departureTime={departureTime}
              requiredReturnDate={requiredReturnDate}
              requiredReturnTime={requiredReturnTime}
              startDate={startDate}
              endDate={endDate}
              isRoundTrip={trip.isRoundTrip}
              timezone={trip.timezone}
              onOriginDepartureChange={setOriginDepartureTime}
              onArrivalDateChange={setArrivalDate}
              onArrivalChange={setArrivalTime}
              onDepartureChange={setDepartureTime}
              onRequiredReturnDateChange={setRequiredReturnDate}
              onRequiredReturnTimeChange={setRequiredReturnTime}
              disabled={!canEdit}
            />

            {canEdit && (
              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={saving} className="gap-2">
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save Changes
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </form>

      {/* Revocable Read-Only Share Link */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Link2 className="h-4 w-4 text-primary" />
            Read-Only Share Link
          </CardTitle>
          <CardDescription>
            Share a public read-only snapshot of this itinerary. Revoke anytime to invalidate the
            token.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Enable read-only public link</span>
            <Switch
              checked={shareEnabled}
              onCheckedChange={toggleShare}
              disabled={!canEdit || updatingShare}
            />
          </div>
          {shareEnabled && shareUrl && (
            <div className="flex gap-2">
              <Input readOnly value={shareUrl} />
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(shareUrl);
                    toast.success("Share link copied!");
                  } catch {
                    toast.error("Could not copy the link. You can copy it from the field.");
                  }
                }}
                className="shrink-0 gap-1.5"
              >
                <Copy className="h-4 w-4" />
                Copy
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {isOwner && (
        <Card className="border-red-200 dark:border-red-900">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-destructive">
              <ShieldAlert className="h-4 w-4" />
              Delete Trip
            </CardTitle>
            <CardDescription>
              Deleting this trip permanently removes its itinerary, expenses, comments, and shared
              documents.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteTrip}
              disabled={deleting}
              className="gap-2"
            >
              {deleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Permanently Delete Trip
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
