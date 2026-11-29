import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarDays,
  Map,
  Wallet,
  Users,
  Sparkles,
  AlertTriangle,
  CheckSquare,
  Lightbulb,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default async function TripOverviewPage({ params }) {
  const { tripId } = await params;

  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      days: {
        orderBy: { dayNumber: "asc" },
        include: { _count: { select: { activities: true } } },
      },
      expenses: { select: { convertedAmount: true } },
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
    },
  });

  if (!trip) notFound();

  const actualSpent = trip.expenses.reduce((sum, e) => sum + Number(e.convertedAmount), 0);
  const packingList = Array.isArray(trip.packingList) ? trip.packingList : [];
  const travelTips = Array.isArray(trip.travelTips) ? trip.travelTips : [];
  const warnings = Array.isArray(trip.warnings) ? trip.warnings : [];
  const assumptions = Array.isArray(trip.assumptions) ? trip.assumptions : [];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Planned Days</div>
            <div className="mt-1 font-display text-2xl font-bold">
              {trip.days.length} / {trip.durationDays}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Total Budget</div>
            <div className="mt-1 font-display text-2xl font-bold text-primary">
              {formatMoney(Number(trip.totalBudget), trip.currency)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Actual Expenses</div>
            <div className="mt-1 font-display text-2xl font-bold">
              {formatMoney(actualSpent, trip.currency)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Collaborators</div>
            <div className="mt-1 font-display text-2xl font-bold">{trip.members.length}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">Trip Summary &amp; Quick Actions</CardTitle>
            <Button asChild size="sm" className="gap-1.5">
              <Link href={`/trips/${trip.id}/itinerary`}>
                <Sparkles className="h-4 w-4" />
                {trip.days.length > 0 ? "Open Itinerary" : "Generate Itinerary"}
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {trip.summary ||
                `A ${trip.durationDays}-day ${trip.pace.toLowerCase()} trip from ${trip.originName} to ${trip.destinationName}.`}
            </p>

            <div className="flex flex-wrap gap-2">
              {(trip.interests || []).map((interest) => (
                <Badge key={interest} variant="secondary">
                  {interest}
                </Badge>
              ))}
            </div>

            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <Button asChild variant="outline" className="justify-start gap-2">
                <Link href={`/trips/${trip.id}/itinerary`}>
                  <CalendarDays className="h-4 w-4 text-primary" />
                  Day-by-Day Timeline
                </Link>
              </Button>
              <Button asChild variant="outline" className="justify-start gap-2">
                <Link href={`/trips/${trip.id}/map`}>
                  <Map className="h-4 w-4 text-primary" />
                  Map &amp; Route Optimizer
                </Link>
              </Button>
              <Button asChild variant="outline" className="justify-start gap-2">
                <Link href={`/trips/${trip.id}/budget`}>
                  <Wallet className="h-4 w-4 text-primary" />
                  Budget &amp; Expense Splitting
                </Link>
              </Button>
              <Button asChild variant="outline" className="justify-start gap-2">
                <Link href={`/trips/${trip.id}/members`}>
                  <Users className="h-4 w-4 text-primary" />
                  Manage Collaborators
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckSquare className="h-4 w-4 text-primary" />
              Suggested Packing List
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {packingList.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Generate your itinerary to receive tailored packing suggestions.
              </p>
            ) : (
              packingList.slice(0, 6).map((item, idx) => (
                <div key={idx} className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2 text-xs">
                  <span>{item.item || item.label || String(item)}</span>
                  {item.category && <Badge variant="outline">{item.category}</Badge>}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {(travelTips.length > 0 || warnings.length > 0 || assumptions.length > 0) && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Lightbulb className="h-4 w-4 text-amber-500" />
                Travel Tips &amp; Assumptions
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              {travelTips.map((tip, i) => (
                <p key={`tip-${i}`}>• {tip}</p>
              ))}
              {assumptions.map((a, i) => (
                <p key={`assump-${i}`} className="text-xs italic">
                  Assumption: {a}
                </p>
              ))}
            </CardContent>
          </Card>

          {warnings.length > 0 && (
            <Card className="border-amber-200 dark:border-amber-900">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4" />
                  Important Planning Warnings
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-amber-900 dark:text-amber-200">
                {warnings.map((w, i) => (
                  <p key={i}>• {w}</p>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
