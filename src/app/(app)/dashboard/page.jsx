import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Briefcase,
  CalendarClock,
  CheckCircle2,
  MapPin,
  Receipt,
  Wallet,
  PlusCircle,
  Heart,
  Sparkles,
  Bell,
  Activity,
  Bot,
  ArrowRight,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { getDestinationsSafe } from "@/lib/curated-destinations";
import { getRegionalTheme } from "@/config/regional-themes";
import { scoreDestinations } from "@/lib/recommendations";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TripCard } from "@/components/dashboard/trip-card";
import { SpendingChart } from "@/components/dashboard/spending-chart";
import { CountdownCard } from "@/components/dashboard/countdown-card";
import { EmptyState } from "@/components/empty-state";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Travel Journal Dashboard",
};

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [trips, wishlist, savedPlaces, auditLogs, notifications, allDestinations] =
    await Promise.all([
      prisma.trip.findMany({
        where: {
          OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }],
        },
        orderBy: { startDate: "asc" },
        include: {
          members: {
            include: {
              user: { select: { id: true, name: true, image: true } },
            },
          },
          expenses: { select: { convertedAmount: true } },
        },
      }),
      prisma.wishlistItem.findMany({
        where: { userId: user.id },
        include: { destination: true },
        take: 4,
        orderBy: { createdAt: "desc" },
      }),
      prisma.savedPlace.findMany({
        where: { userId: user.id },
        take: 4,
        orderBy: { createdAt: "desc" },
      }),
      prisma.auditLog.findMany({
        where: {
          OR: [{ userId: user.id }, { trip: { members: { some: { userId: user.id } } } }],
        },
        orderBy: { createdAt: "desc" },
        take: 6,
      }),
      prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 4,
      }),
      getDestinationsSafe(),
    ]);

  const now = new Date();
  const normalizedTrips = trips.map((t) => ({
    ...t,
    totalBudget: Number(t.totalBudget),
    estimatedTotalCost: Number(t.estimatedTotalCost),
    actualSpent: t.expenses.reduce((acc, e) => acc + Number(e.convertedAmount), 0),
  }));

  const upcomingTrips = normalizedTrips.filter(
    (t) =>
      t.status === "UPCOMING" ||
      t.status === "ACTIVE" ||
      (t.status === "PLANNING" && new Date(t.endDate) >= now)
  );
  const completedTrips = normalizedTrips.filter((t) => t.status === "COMPLETED");
  const distinctDestinations = new Set(
    normalizedTrips.map((t) => t.destinationCity || t.destinationName)
  ).size;
  const totalExpenses = normalizedTrips.reduce((sum, t) => sum + t.actualSpent, 0);
  const remainingUpcomingBudget = upcomingTrips.reduce(
    (sum, t) => sum + Math.max(0, t.totalBudget - t.actualSpent),
    0
  );

  const nextTrip = upcomingTrips[0] || null;
  const recentTrips = [...normalizedTrips]
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, 3);

  const spendingChartData = normalizedTrips.slice(0, 6).map((t) => ({
    label: t.title.length > 11 ? `${t.title.slice(0, 10)}..` : t.title,
    amount: Math.round(t.actualSpent),
    budget: Math.round(t.totalBudget),
  }));

  const recommended = scoreDestinations(allDestinations, {
    interests: user.travelInterests || [],
    dailyBudget: user.defaultBudget ? Number(user.defaultBudget) / 4 : null,
    wishlistDestinationIds: wishlist.map((w) => w.destinationId),
  }).slice(0, 3);

  const stats = [
    { label: "Total Journeys", value: String(normalizedTrips.length), icon: Briefcase },
    { label: "Upcoming", value: String(upcomingTrips.length), icon: CalendarClock },
    { label: "Completed", value: String(completedTrips.length), icon: CheckCircle2 },
    { label: "Regions Visited", value: String(distinctDestinations), icon: MapPin },
    {
      label: "Logged Expenses",
      value: formatMoney(totalExpenses, user.preferredCurrency),
      icon: Receipt,
    },
    {
      label: "Budget Remaining",
      value: formatMoney(remainingUpcomingBudget, user.preferredCurrency),
      icon: Wallet,
    },
  ];

  const postcardCount = wishlist.length + savedPlaces.length;

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Indian Travel Journal Header */}
      <div className="relative overflow-hidden rounded-xl border border-border bg-card bg-atlas-grid p-5 shadow-soft sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <p className="font-hindi text-sm text-primary">सफ़रनामा · Personal Travel Diary</p>
            <h1 className="font-editorial text-2xl font-bold tracking-tight sm:text-3xl">
              Your Travel Journal
            </h1>
            <p className="text-sm text-muted-foreground">
              Upcoming railway-style trip tickets, ₹ expense health, saved postcards &amp; Safar Sathi AI.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button asChild variant="outline" className="gap-1.5">
              <Link href="/assistant">
                <Bot className="h-4 w-4 text-primary" />
                Ask Safar Sathi
              </Link>
            </Button>
            <Button asChild className="gap-2">
              <Link href="/trips/new">
                <PlusCircle className="h-4 w-4" />
                Plan New Journey
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label}>
              <CardContent className="p-3.5 sm:p-4">
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="truncate">{stat.label}</span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-accent/30 bg-primary/10 text-primary">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="mt-2 truncate font-editorial text-xl font-bold tabular-nums text-foreground sm:text-2xl">
                  {stat.value}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Upcoming Tickets + Countdown */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-editorial text-xl font-bold sm:text-2xl">
              Upcoming &amp; Active Journeys
            </h2>
            <Link href="/trips" className="text-xs font-semibold text-primary hover:underline sm:text-sm">
              View all →
            </Link>
          </div>
          {upcomingTrips.length === 0 ? (
            <EmptyState
              withIllustration
              title="Your journal pages are ready"
              description="Open the 5-step guided journey planner to craft your first grounded itinerary."
              action={
                <Button asChild>
                  <Link href="/trips/new">Plan My Journey</Link>
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
              {upcomingTrips.slice(0, 4).map((trip) => (
                <TripCard key={trip.id} trip={trip} currentUserId={user.id} />
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <CountdownCard trip={nextTrip} />

          {/* Safar Sathi AI Companion Shortcut */}
          <Card className="border-accent/40 bg-gradient-to-br from-card to-muted/50">
            <CardHeader className="pb-2.5">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-primary" />
                  Safar Sathi · सफ़र साथी
                </span>
                <Badge variant="accent" className="text-[10px]">AI Guide</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-muted-foreground">
              <p>
                Ask Safar Sathi to check regional permits, trim budgets in ₹, or recommend
                vegetarian spots along your route.
              </p>
              <Button asChild variant="outline" size="sm" className="w-full gap-1.5">
                <Link href="/assistant">
                  Open Travel Companion <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Bell className="h-4 w-4 text-primary" />
                Dispatches &amp; Reminders
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {notifications.length === 0 ? (
                <p className="text-xs text-muted-foreground">All caught up on reminders.</p>
              ) : (
                notifications.map((n) => (
                  <Link
                    key={n.id}
                    href={n.actionUrl || "/notifications"}
                    className="block rounded-xl border border-border bg-background/60 p-3 text-xs transition-colors hover:border-primary/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{n.title}</span>
                      {!n.isRead && <Badge className="px-1.5 py-0 text-[10px]">New</Badge>}
                    </div>
                    <p className="mt-1 line-clamp-2 text-muted-foreground">{n.message}</p>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Spending Chart & Activity Journal */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">Travel Spending vs. Planned Budget</CardTitle>
          </CardHeader>
          <CardContent>
            <SpendingChart data={spendingChartData} currency={user.preferredCurrency} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-primary" />
              Journal Log
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {auditLogs.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Revisions, splits, and collaborator updates appear here.
              </p>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="border-b border-dashed border-border pb-2.5 last:border-0 last:pb-0">
                  <div className="text-xs font-medium text-foreground">
                    {log.action.replace(/_/g, " ")}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Saved Postcards + Regional Picks */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Heart className="h-4 w-4 text-primary" />
              Saved Postcards ({postcardCount})
            </CardTitle>
            <Link href="/saved" className="text-xs font-semibold text-primary hover:underline">
              Manage →
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {wishlist.length === 0 && savedPlaces.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No saved postcards yet. Browse{" "}
                <Link href="/explore" className="text-primary underline">
                  Explore India
                </Link>{" "}
                to bookmark places for future journeys.
              </p>
            ) : (
              <>
                {wishlist.map((w) => {
                  const thumb =
                    getRegionalTheme(w.destination.name).illustration || w.destination.coverImage;
                  return (
                    <Link
                      key={w.id}
                      href={`/destinations/${w.destination.slug}`}
                      className="postcard-stamp flex items-center justify-between gap-2 rounded-xl border border-border bg-background/60 p-3 transition-colors hover:border-primary/40"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <img
                          src={w.destination.isIndian ? thumb : w.destination.coverImage}
                          alt={w.destination.name}
                          className="h-12 w-16 shrink-0 rounded-lg border border-border object-cover"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-editorial text-base font-bold">
                            {w.destination.name}
                          </div>
                          <div className="truncate text-xs text-muted-foreground">
                            {w.destination.country}
                          </div>
                        </div>
                      </div>
                      <Badge variant="outline" className="shrink-0">
                        {w.category}
                      </Badge>
                    </Link>
                  );
                })}
                {savedPlaces.map((sp) => (
                  <Link
                    key={sp.id}
                    href="/saved"
                    className="postcard-stamp flex items-center justify-between gap-2 rounded-xl border border-border bg-background/60 p-3 transition-colors hover:border-primary/40"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-editorial text-base font-bold">{sp.title}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {sp.locationName || sp.country || "Saved place"}
                      </div>
                    </div>
                    <Badge variant="muted" className="shrink-0">
                      Saved Place
                    </Badge>
                  </Link>
                ))}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="h-4 w-4 text-primary" />
              Curated For Your Tastes
            </CardTitle>
            <Link href="/explore" className="text-xs font-semibold text-primary hover:underline">
              Explore all →
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {recommended.map((dest) => (
              <Link
                key={dest.slug}
                href={`/destinations/${dest.slug}`}
                className="postcard-stamp flex items-center justify-between gap-3 rounded-xl border border-border bg-background/60 p-3 transition-colors hover:border-primary/40"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src={dest.coverImage}
                    alt={dest.name}
                    className="h-12 w-16 shrink-0 rounded-lg border border-border object-cover"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-editorial text-base font-bold">
                      {dest.name}, {dest.country}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {dest.recommendationExplanation}
                    </div>
                  </div>
                </div>
                <Badge className="shrink-0 tabular-nums">{dest.recommendationScore}%</Badge>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      {recentTrips.length > 0 && (
        <div className="space-y-4">
          <h2 className="font-editorial text-xl font-bold sm:text-2xl">Recently Updated Diaries</h2>
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 md:grid-cols-3">
            {recentTrips.map((trip) => (
              <TripCard key={trip.id} trip={trip} currentUserId={user.id} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
