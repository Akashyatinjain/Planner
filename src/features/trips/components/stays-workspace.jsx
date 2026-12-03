"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  BedDouble,
  CheckCircle2,
  ExternalLink,
  Info,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { formatMoney } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";

export function StaysWorkspace({ trip, initialStays = [], canEdit }) {
  const [stays, setStays] = useState(initialStays);
  const [searchResult, setSearchResult] = useState(null);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [nightlyRate, setNightlyRate] = useState("3500");
  const [roomsRequired, setRoomsRequired] = useState(
    String(Math.max(1, Math.ceil((trip.adultsCount || 2) / 2)))
  );
  const [bookingUrl, setBookingUrl] = useState("");
  const [checkInDate, setCheckInDate] = useState(String(trip.startDate).slice(0, 10));
  const [checkOutDate, setCheckOutDate] = useState(String(trip.endDate).slice(0, 10));

  async function runEstimateSearch() {
    setSearching(true);
    try {
      const qs = new URLSearchParams({
        destination: trip.destinationName,
        checkIn: checkInDate,
        checkOut: checkOutDate,
        adults: String(trip.adultsCount || 2),
        travelStyle: trip.travelStyle || "STANDARD",
        currency: trip.currency || "INR",
      });
      const { data } = await apiRequest(`/api/v1/hotels/search?${qs.toString()}`);
      setSearchResult(data);
    } catch (err) {
      toast.error(err.message || "Could not fetch stay estimates.");
    } finally {
      setSearching(false);
    }
  }

  async function addStay({ stayName, rate, link, confirmed = false }) {
    if (!stayName?.trim()) return;
    if (!checkInDate || !checkOutDate || checkOutDate <= checkInDate) {
      toast.error("Choose a check-out date after check-in.");
      return;
    }
    setSaving(true);
    try {
      const { data } = await apiRequest(`/api/v1/trips/${trip.id}/stays`, {
        method: "POST",
        body: JSON.stringify({
          name: stayName.trim(),
          checkInDate,
          checkOutDate,
          roomsRequired: Number(roomsRequired) || 1,
          nightlyRate: Number(rate) || 0,
          bookingUrl: link?.trim() || null,
          isConfirmed: confirmed,
        }),
      });
      setStays((prev) => [...prev, data.stay]);
      setName("");
      setBookingUrl("");
      toast.success("Accommodation saved cleanly");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleConfirm(stay) {
    try {
      const { data } = await apiRequest(`/api/v1/trips/${trip.id}/stays`, {
        method: "PATCH",
        body: JSON.stringify({ id: stay.id, isConfirmed: !stay.isConfirmed }),
      });
      setStays((prev) => prev.map((s) => (s.id === stay.id ? data.stay : s)));
      toast.success(data.stay.isConfirmed ? "Stay marked confirmed" : "Reverted to planning estimate");
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function deleteStay(id) {
    try {
      await apiRequest(`/api/v1/trips/${trip.id}/stays?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setStays((prev) => prev.filter((s) => s.id !== id));
      toast.success("Stay removed");
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/60 p-4 text-xs text-amber-900 sm:flex-row sm:items-center dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>
            Stay prices listed without a confirmation reference are{" "}
            <strong>planning estimates only</strong> — live room availability is never assumed
            unless confirmed directly on a booking platform.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={runEstimateSearch}
          disabled={searching}
          className="shrink-0 gap-1.5"
        >
          {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          Find Stay Tiers &amp; Links
        </Button>
      </div>

      {searchResult && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Stay Planning Tiers for {trip.destinationName}
            </CardTitle>
            <CardDescription>{searchResult.disclaimer}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3">
            {searchResult.results.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-border p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline">{item.tier}</Badge>
                    <Badge variant="accent">ESTIMATED</Badge>
                  </div>
                  <div className="font-semibold text-sm">{item.name}</div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    ~{formatMoney(item.estimatedNightlyRate, searchResult.currency)} / night ×{" "}
                    {item.nights} nights × {item.roomsRequired} room(s)
                  </div>
                  <div className="font-display text-lg font-bold text-primary tabular-nums">
                    {formatMoney(item.estimatedTotalCost, searchResult.currency)}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canEdit && (
                    <Button
                      size="sm"
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        addStay({
                          stayName: item.name,
                          rate: item.estimatedNightlyRate,
                          link: item.bookingUrl,
                        })
                      }
                      className="flex-1 gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add to Trip
                    </Button>
                  )}
                  <Button asChild size="sm" variant="outline" className="gap-1">
                    <a href={item.bookingUrl} target="_blank" rel="noopener noreferrer">
                      Check Live <ExternalLink className="h-3 w-3" />
                    </a>
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {canEdit && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Record Hotel, Homestay or Hostel</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-12">
              <div className="space-y-1 sm:col-span-4">
                <Label htmlFor="stay-name">Property Name</Label>
                <Input
                  id="stay-name"
                  placeholder="e.g. Zostel Old Manali"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="stay-rate">Nightly Rate</Label>
                <Input
                  id="stay-rate"
                  type="number"
                  min="0"
                  value={nightlyRate}
                  onChange={(e) => setNightlyRate(e.target.value)}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="stay-rooms">Rooms</Label>
                <Input
                  id="stay-rooms"
                  type="number"
                  min="1"
                  max="20"
                  value={roomsRequired}
                  onChange={(e) => setRoomsRequired(e.target.value)}
                />
              </div>
              <div className="grid gap-3 min-[420px]:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="stay-check-in">Check-in</Label>
                  <Input id="stay-check-in" type="date" value={checkInDate} onChange={(event) => setCheckInDate(event.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="stay-check-out">Check-out</Label>
                  <Input id="stay-check-out" type="date" min={checkInDate || undefined} value={checkOutDate} onChange={(event) => setCheckOutDate(event.target.value)} required />
                </div>
              </div>
              <div className="space-y-1 sm:col-span-3">
                <Label htmlFor="stay-link">Booking URL (https://)</Label>
                <Input
                  id="stay-link"
                  placeholder="https://..."
                  value={bookingUrl}
                  onChange={(e) => setBookingUrl(e.target.value)}
                />
              </div>
              <div className="flex items-end sm:col-span-1">
                <Button
                  type="button"
                  disabled={saving || !name.trim()}
                  onClick={() => addStay({ stayName: name, rate: nightlyRate, link: bookingUrl })}
                  className="w-full"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {stays.length === 0 ? (
        <EmptyState
          icon={BedDouble}
          title="No accommodations added yet"
          description="Search planning tiers above or add your own booked hotel/homestay to include room math in your trip budget."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {stays.map((stay) => (
            <Card key={stay.id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={stay.isConfirmed ? "success" : "accent"}>
                        {stay.isConfirmed ? "CONFIRMED BOOKING" : stay.verificationStatus}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {stay.nights} nights × {stay.roomsRequired} room(s)
                      </span>
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold">{stay.name}</h3>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-display text-lg font-bold text-primary">
                      {formatMoney(stay.totalCost, stay.currency)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatMoney(stay.nightlyRate, stay.currency)} / night
                    </div>
                  </div>
                </div>

                {stay.notes && <p className="text-xs text-muted-foreground">{stay.notes}</p>}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <div className="flex gap-2">
                    {canEdit && (
                      <Button
                        size="sm"
                        variant={stay.isConfirmed ? "secondary" : "outline"}
                        onClick={() => toggleConfirm(stay)}
                        className="gap-1.5"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {stay.isConfirmed ? "Confirmed" : "Mark Confirmed"}
                      </Button>
                    )}
                    {stay.bookingUrl && (
                      <Button asChild size="sm" variant="outline" className="gap-1">
                        <a href={stay.bookingUrl} target="_blank" rel="noopener noreferrer">
                          Booking <ExternalLink className="h-3 w-3" />
                        </a>
                      </Button>
                    )}
                  </div>
                  {canEdit && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => deleteStay(stay.id)}
                      aria-label="Delete stay"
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
