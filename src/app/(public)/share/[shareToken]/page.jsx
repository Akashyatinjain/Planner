import { notFound } from "next/navigation";
import Link from "next/link";
import { Calendar, MapPin, Clock, ShieldCheck, Info, BedDouble } from "lucide-react";
import { shareExportService } from "@/server/services/share-export.service";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateRange } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import { minorToMajor } from "@/server/repositories/base";

export const dynamic = "force-dynamic";

export default async function SharedTripPage({ params }) {
  const { shareToken } = await params;
  const trip = await shareExportService.resolveSharedTrip(shareToken);

  if (!trip) notFound();

  return (
    <div className="container max-w-4xl space-y-8 py-10">
      <div className="space-y-3 rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Badge variant="secondary">Read-Only Shared Itinerary</Badge>
          <Button asChild size="sm">
            <Link href="/register">Plan your own with TripCraft AI</Link>
          </Button>
        </div>
        <h1 className="font-display text-3xl font-bold">{trip.title}</h1>
        <p className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <MapPin className="h-4 w-4 text-primary" />
            {trip.originName} → {trip.destinationName}
          </span>
          <span className="flex items-center gap-1">
            <Calendar className="h-4 w-4" />
            {formatDateRange(trip.startDate, trip.endDate)}
          </span>
        </p>
        {trip.summary && <p className="text-sm text-muted-foreground">{trip.summary}</p>}
      </div>

      {trip.accommodations?.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <BedDouble className="h-4 w-4 text-primary" />
              Stays &amp; Accommodations
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {trip.accommodations.map((stay) => (
              <div key={stay.id} className="rounded-xl border border-border p-3 text-sm">
                <p className="font-semibold">{stay.name}</p>
                {stay.address && <p className="text-xs text-muted-foreground">{stay.address}</p>}
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDateRange(stay.checkInDate, stay.checkOutDate)}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="space-y-6">
        {trip.days.map((day) => (
          <Card key={day.id}>
            <CardHeader className="border-b border-border pb-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">
                  Day {day.dayNumber}: {day.title}
                </CardTitle>
                <span className="text-xs font-medium text-muted-foreground">
                  {day.localDate ||
                    new Date(day.date).toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    })}
                </span>
              </div>
              {day.description && (
                <p className="text-sm text-muted-foreground">{day.description}</p>
              )}
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              {day.activities.map((act) => {
                const cost =
                  act.estimatedCostMinor > 0n
                    ? minorToMajor(act.estimatedCostMinor)
                    : Number(act.estimatedCost);
                return (
                  <div
                    key={act.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-border p-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Clock className="h-3.5 w-3.5 text-primary" />
                        <span>
                          {act.startTime || "Flexible"} – {act.endTime || ""}
                        </span>
                        <Badge
                          variant={act.verificationStatus === "VERIFIED" ? "success" : "accent"}
                          className="text-[10px]"
                        >
                          {act.verificationStatus === "VERIFIED" ? (
                            <ShieldCheck className="h-3 w-3" />
                          ) : (
                            <Info className="h-3 w-3" />
                          )}
                          {act.verificationStatus}
                        </Badge>
                      </div>
                      <h3 className="font-semibold">{act.title}</h3>
                      <p className="text-xs text-muted-foreground">{act.locationName}</p>
                      {act.description && (
                        <p className="text-xs text-muted-foreground">{act.description}</p>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-primary">
                      {formatMoney(cost, act.currency)}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
