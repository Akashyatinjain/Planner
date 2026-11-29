import { adminRepository } from "@/server/repositories/admin.repository";
import { prisma } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Briefcase, Map, Cpu } from "lucide-react";
import { formatMoney } from "@/lib/money";

export const metadata = {
  title: "Admin Dashboard",
};

export default async function AdminDashboardPage() {
  const [overview, destCount, telemetry] = await Promise.all([
    adminRepository.getAnalyticsOverview({ days: 30 }),
    prisma.destination.count(),
    adminRepository.listAnonymizedTrips({ page: 1, limit: 6 }),
  ]);

  const cards = [
    { label: "Total Active Users", value: overview.users.total, icon: Users },
    { label: "Total Trips Planned", value: overview.trips.total, icon: Briefcase },
    { label: "Catalog Destinations", value: destCount, icon: Map },
    { label: "Provider Calls (30d)", value: overview.apiUsage.totalCalls, icon: Cpu },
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
          <CardTitle className="text-base">Recent Anonymized Trip Telemetry</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {telemetry.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No trips recorded yet.</p>
          ) : (
            telemetry.items.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm"
              >
                <div>
                  <div className="font-semibold">
                    {t.country} • {t.durationDays}d ({t.travelStyle} / {t.pace})
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Ref #{t.id.slice(0, 8)} • Budget {formatMoney(t.totalBudget, t.currency)} •{" "}
                    {t.counts.activities} activities • {t.counts.members} members
                  </div>
                </div>
                <div className="text-xs text-muted-foreground">
                  {t.status} • {new Date(t.createdAt).toLocaleDateString()}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
