import { prisma } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Briefcase, Map, Cpu } from "lucide-react";

export const metadata = {
  title: "Admin Dashboard",
};

export default async function AdminDashboardPage() {
  const [userCount, tripCount, destCount, apiCalls, recentTrips] = await Promise.all([
    prisma.user.count(),
    prisma.trip.count(),
    prisma.destination.count(),
    prisma.apiUsageLog.count(),
    prisma.trip.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      include: { owner: { select: { name: true, email: true } } },
    }),
  ]);

  const cards = [
    { label: "Total Users", value: userCount, icon: Users },
    { label: "Total Trips", value: tripCount, icon: Briefcase },
    { label: "Catalog Destinations", value: destCount, icon: Map },
    { label: "AI API Calls Logged", value: apiCalls, icon: Cpu },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label}>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{c.label}</span>
                  <Icon className="h-4 w-4 text-primary" />
                </div>
                <div className="mt-2 font-display text-3xl font-bold">{c.value}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Platform Trips</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {recentTrips.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm"
            >
              <div>
                <div className="font-semibold">{t.title}</div>
                <div className="text-xs text-muted-foreground">
                  {t.destinationName} • Owner: {t.owner?.name || t.owner?.email}
                </div>
              </div>
              <div className="text-xs text-muted-foreground">
                {t.status} • {new Date(t.createdAt).toLocaleDateString()}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
