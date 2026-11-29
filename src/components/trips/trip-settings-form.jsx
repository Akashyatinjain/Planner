"use client";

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
import { CURRENCIES } from "@/lib/constants";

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
  const [startDate, setStartDate] = useState(new Date(trip.startDate).toISOString().split("T")[0]);
  const [endDate, setEndDate] = useState(new Date(trip.endDate).toISOString().split("T")[0]);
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
      const res = await fetch(`/api/trips/${trip.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          summary,
          status,
          pace,
          currency,
          totalBudget: Number(totalBudget),
          startDate,
          endDate,
          expectedVersion: trip.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to update trip.");
        return;
      }
      toast.success("Trip settings updated.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function toggleShare(enabled) {
    setUpdatingShare(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Could not update share link.");
        return;
      }
      setShareEnabled(json.data.shareEnabled);
      setShareToken(json.data.shareToken || "");
      toast.success(
        json.data.shareEnabled ? "Read-only share link enabled." : "Share link revoked."
      );
    } finally {
      setUpdatingShare(false);
    }
  }

  async function handleDeleteTrip() {
    if (!window.confirm(`Permanently delete "${trip.title}"?`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Could not delete trip.");
        return;
      }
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
                onClick={() => {
                  navigator.clipboard.writeText(shareUrl);
                  toast.success("Share link copied!");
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
