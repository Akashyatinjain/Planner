"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, ExternalLink, Loader2, Plus, Search, Train, Trash2 } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { formatMoney } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/empty-state";

export function TransportWorkspace({ trip, initialSegments = [], canEdit }) {
  const [segments, setSegments] = useState(initialSegments);
  const [estimates, setEstimates] = useState(null);
  const [loadingEst, setLoadingEst] = useState(false);
  const [saving, setSaving] = useState(false);

  const [legType, setLegType] = useState("OUTBOUND");
  const [mode, setMode] = useState("TRAIN");
  const [carrierName, setCarrierName] = useState("");
  const [estimatedFare, setEstimatedFare] = useState("1200");

  async function loadEstimates() {
    setLoadingEst(true);
    try {
      const qs = new URLSearchParams({
        origin: trip.originName,
        destination: trip.destinationName,
        travellers: String((trip.adultsCount || 1) + (trip.childrenCount || 0)),
        startDate: String(trip.startDate).slice(0, 10),
        currency: trip.currency || "INR",
      });
      const { data } = await apiRequest(`/api/v1/transport/search?${qs.toString()}`);
      setEstimates(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoadingEst(false);
    }
  }

  async function addSegment(payload) {
    setSaving(true);
    try {
      const { data } = await apiRequest(`/api/v1/trips/${trip.id}/transport`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setSegments((prev) => [...prev, data.segment]);
      setCarrierName("");
      toast.success("Transport leg recorded cleanly");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteSegment(id) {
    try {
      await apiRequest(`/api/v1/trips/${trip.id}/transport?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setSegments((prev) => prev.filter((s) => s.id !== id));
      toast.success("Transport leg removed");
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center">
        <div className="space-y-1 text-xs text-muted-foreground">
          <div className="font-semibold text-foreground">
            Route Corridor: {trip.originName} → {trip.destinationName}
          </div>
          <p>
            Track outbound, local (auto/metro/taxi), and return legs. External links connect directly
            to IRCTC, RedBus, and Google Flights without fabricated availability claims.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={loadEstimates}
          disabled={loadingEst}
          className="shrink-0 gap-1.5"
        >
          {loadingEst ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          Check Transit Options &amp; Advisories
        </Button>
      </div>

      {estimates && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              India &amp; Global Transit Options (~{estimates.estimatedDistanceKm} km est.)
            </CardTitle>
            <CardDescription>{estimates.disclaimer}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {estimates.advisories?.length > 0 && (
              <div className="space-y-2">
                {estimates.advisories.map((adv, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>{adv.message}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              {estimates.options.map((opt, idx) => (
                <div
                  key={`${opt.mode}-${idx}`}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border p-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline">{opt.mode}</Badge>
                      <Badge variant="accent">{opt.verificationStatus}</Badge>
                    </div>
                    <div className="font-semibold text-sm">{opt.label}</div>
                    <div className="text-xs text-muted-foreground">
                      {opt.estimatedDurationHours ? `~${opt.estimatedDurationHours} hrs • ` : ""}
                      {opt.isPerPerson
                        ? `~${formatMoney(opt.estimatedFarePerPersonInr, "INR")} / person est.`
                        : `~${formatMoney(opt.estimatedFarePerGroupInr, "INR")} / day group est.`}
                    </div>
                    <p className="text-xs text-muted-foreground">{opt.note}</p>
                  </div>
                  <div className="flex gap-2">
                    {canEdit && (
                      <Button
                        size="sm"
                        disabled={saving}
                        onClick={() =>
                          addSegment({
                            legType: opt.mode === "LOCAL_AUTO_CAB" ? "LOCAL" : "OUTBOUND",
                            mode: opt.mode,
                            carrierName: opt.label,
                            originName: trip.originName,
                            destinationName: trip.destinationName,
                            estimatedFare: opt.estimatedFarePerPersonInr ?? opt.estimatedFarePerGroupInr ?? 0,
                            isPerPerson: opt.isPerPerson,
                            bookingUrl: opt.bookingUrl,
                            notes: opt.note,
                          })
                        }
                        className="flex-1 gap-1"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Segment
                      </Button>
                    )}
                    {opt.bookingUrl && (
                      <Button asChild size="sm" variant="outline" className="gap-1">
                        <a href={opt.bookingUrl} target="_blank" rel="noopener noreferrer">
                          Check Schedule <ExternalLink className="h-3 w-3" />
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {canEdit && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Add Custom Transit Leg</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-12">
              <div className="space-y-1 sm:col-span-2">
                <Label>Leg Type</Label>
                <Select value={legType} onValueChange={setLegType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="OUTBOUND">Outbound</SelectItem>
                    <SelectItem value="LOCAL">Local</SelectItem>
                    <SelectItem value="RETURN">Return</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1 sm:col-span-3">
                <Label>Mode</Label>
                <Select value={mode} onValueChange={setMode}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TRAIN">Train (Indian Rail / Euro)</SelectItem>
                    <SelectItem value="BUS">Volvo / Sleeper Bus</SelectItem>
                    <SelectItem value="FLIGHT">Flight</SelectItem>
                    <SelectItem value="CAR">Taxi / Cab</SelectItem>
                    <SelectItem value="LOCAL_AUTO_CAB">Auto-Rickshaw / Metro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1 sm:col-span-4">
                <Label>Carrier / Service</Label>
                <Input
                  placeholder="e.g. Vande Bharat 22477 or IndiGo 6E"
                  value={carrierName}
                  onChange={(e) => setCarrierName(e.target.value)}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Est. Fare</Label>
                <Input
                  type="number"
                  min="0"
                  value={estimatedFare}
                  onChange={(e) => setEstimatedFare(e.target.value)}
                />
              </div>
              <div className="flex items-end sm:col-span-1">
                <Button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    addSegment({
                      legType,
                      mode,
                      carrierName: carrierName.trim() || mode,
                      originName: legType === "RETURN" ? trip.destinationName : trip.originName,
                      destinationName: legType === "RETURN" ? trip.originName : trip.destinationName,
                      estimatedFare: Number(estimatedFare) || 0,
                      isPerPerson: true,
                    })
                  }
                  className="w-full"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {segments.length === 0 ? (
        <EmptyState
          icon={Train}
          title="No transport legs saved yet"
          description="Fetch route options above or add your outbound, local auto/metro, and return journeys."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {segments.map((seg) => (
            <Card key={seg.id}>
              <CardContent className="flex items-start justify-between gap-3 p-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge>{seg.legType}</Badge>
                    <Badge variant="outline">{seg.mode}</Badge>
                    <Badge variant={seg.isConfirmed ? "success" : "accent"}>
                      {seg.verificationStatus}
                    </Badge>
                  </div>
                  <div className="font-semibold text-sm">
                    {seg.carrierName || seg.mode}: {seg.originName} → {seg.destinationName}
                  </div>
                  {seg.notes && <p className="text-xs text-muted-foreground">{seg.notes}</p>}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className="font-display font-bold text-primary tabular-nums">
                    {formatMoney(seg.estimatedFare, seg.currency)}
                  </div>
                  {canEdit && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => deleteSegment(seg.id)}
                      aria-label="Delete transport segment"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
