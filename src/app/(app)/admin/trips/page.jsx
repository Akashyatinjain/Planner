import { adminRepository } from "@/server/repositories/admin.repository";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/money";

export const metadata = {
  title: "Admin — Anonymized Trip Telemetry",
};

export default async function AdminTripsPage({ searchParams }) {
  const sp = await searchParams;
  const page = Number(sp?.page) || 1;
  const status = sp?.status || "ALL";
  const telemetry = await adminRepository.listAnonymizedTrips({ page, limit: 25, status });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Anonymized Trip Telemetry ({telemetry.total})</CardTitle>
        <CardDescription>
          Private trip titles, personal notes, and itinerary locations remain isolated from
          administrator inspection for user privacy.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {telemetry.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No trips match this filter.</p>
        ) : (
          telemetry.items.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm"
            >
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    #{t.id.slice(0, 8)}
                  </span>
                  <span className="font-semibold">{t.country}</span>
                  <Badge variant="outline">{t.durationDays} days</Badge>
                  <Badge variant="muted">{t.travelStyle}</Badge>
                </div>
                <div className="text-xs text-muted-foreground">
                  Budget: {formatMoney(t.totalBudget, t.currency)} • Estimated:{" "}
                  {formatMoney(t.estimatedTotalCost, t.currency)} • {t.counts.days} days /{" "}
                  {t.counts.activities} activities / {t.counts.expenses} expenses
                </div>
              </div>
              <div className="text-right text-xs text-muted-foreground">
                <Badge>{t.status}</Badge>
                <div className="mt-1">{new Date(t.createdAt).toLocaleDateString()}</div>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
