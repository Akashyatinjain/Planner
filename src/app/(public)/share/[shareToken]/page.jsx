import { notFound } from "next/navigation";
import Link from "next/link";
import { Calendar, MapPin, Clock, ShieldCheck, Info } from "lucide-react";
import { prisma } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateRange } from "@/lib/utils";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function SharedTripPage({ params }) {
  const { shareToken } = await params;

  const trip = await prisma.trip.findFirst({
    where: { shareToken, shareEnabled: true },
    include: {
      days: {
        orderBy: { dayNumber: "asc" },
        include: { activities: { orderBy: { sortOrder: "asc" } } },
      },
    },
  });

  if (!trip) notFound();

  return (
    <div className="container max-w-4xl py-10 space-y-8">
      <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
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

      <div className="space-y-6">
        {trip.days.map((day) => (
          <Card key={day.id}>
            <CardHeader className="border-b border-border pb-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">
                  Day {day.dayNumber}: {day.title}
                </CardTitle>
                <span className="text-xs font-medium text-muted-foreground">
                  {new Date(day.date).toLocaleDateString("en-US", {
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
              {day.activities.map((act) => (
                <div
                  key={act.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-border p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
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
                    {formatMoney(Number(act.estimatedCost), act.currency)}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
