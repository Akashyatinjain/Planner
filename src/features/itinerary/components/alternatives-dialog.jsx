"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, MapPin, Plus, Search, ShieldCheck } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function AlternativesDialog({
  open,
  onOpenChange,
  tripId,
  latitude,
  longitude,
  dayId,
  onActivityAdded,
}) {
  const [loading, setLoading] = useState(false);
  const [places, setPlaces] = useState([]);
  const [addingId, setAddingId] = useState(null);

  async function fetchAlternatives() {
    if (latitude == null || longitude == null) {
      toast.error("Destination coordinates are required to search nearby alternatives.");
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        lat: String(latitude),
        lng: String(longitude),
        limit: "12",
      });
      const { data } = await apiRequest(`/api/v1/places/search?${qs.toString()}`);
      setPlaces(data.places || []);
      if (!data.places?.length) {
        toast.info(data.message || "No verified live places returned for these coordinates.");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function addCandidate(place) {
    if (!dayId) return;
    setAddingId(place.externalId || place.canonicalName);
    try {
      const { data } = await apiRequest(`/api/v1/trips/${tripId}/activities`, {
        method: "POST",
        body: JSON.stringify({
          dayId,
          title: place.canonicalName,
          locationName: place.formattedAddress || place.canonicalName,
          placeReferenceId: place.id || null,
          placeId: place.externalId || null,
          latitude: place.latitude,
          longitude: place.longitude,
          durationMinutes: place.estimatedDurationMin || 75,
          openingHours: place.openingHoursText || null,
          bookingUrl: place.sourceUrl || null,
          estimatedCost: 0,
        }),
      });
      toast.success(`Added ${place.canonicalName}`);
      if (onActivityAdded) onActivityAdded(data.activity);
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAddingId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Verified Alternative Places</DialogTitle>
          <DialogDescription>
            Query nearby verified attractions and restaurants to swap or append cleanly.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Button
            type="button"
            variant="outline"
            onClick={fetchAlternatives}
            disabled={loading}
            className="w-full gap-1.5"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Search Nearby Verified Places
          </Button>

          <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {places.map((p, idx) => (
              <div
                key={`${p.externalId || p.canonicalName}-${idx}`}
                className="flex items-start justify-between gap-3 rounded-xl border border-border p-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="success" className="text-[10px]">
                      <ShieldCheck className="h-2.5 w-2.5" />
                      {p.verificationStatus}
                    </Badge>
                    {p.category && (
                      <span className="text-[11px] text-muted-foreground">{p.category}</span>
                    )}
                  </div>
                  <div className="font-medium text-sm">{p.canonicalName}</div>
                  {p.formattedAddress && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{p.formattedAddress}</span>
                    </div>
                  )}
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={addingId === (p.externalId || p.canonicalName)}
                  onClick={() => addCandidate(p)}
                  className="shrink-0 gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </Button>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
