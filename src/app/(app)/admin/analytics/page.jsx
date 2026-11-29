import { adminRepository } from "@/server/repositories/admin.repository";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = {
  title: "Admin — Platform Analytics",
};

export default async function AdminAnalyticsPage() {
  const analytics = await adminRepository.getAnalyticsOverview({ days: 30 });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <div className="text-xs text-muted-foreground">Active Users (30d)</div>
            <div className="mt-2 font-display text-3xl font-bold">
              {analytics.users.active}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                / {analytics.users.total}
              </span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-xs text-muted-foreground">Total Provider Calls (30d)</div>
            <div className="mt-2 font-display text-3xl font-bold text-primary">
              {analytics.apiUsage.totalCalls}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-xs text-muted-foreground">Tokens Consumed (30d)</div>
            <div className="mt-2 font-display text-3xl font-bold">
              {(analytics.apiUsage.promptTokens + analytics.apiUsage.completionTokens).toLocaleString()}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-xs text-muted-foreground">Avg Provider Latency / Est. Cost</div>
            <div className="mt-2 font-display text-2xl font-bold">
              {analytics.apiUsage.avgLatencyMs}ms{" "}
              <span className="text-sm font-medium text-primary">
                (~${analytics.apiUsage.estimatedCostUsd.toFixed(4)})
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Trips by Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {analytics.trips.byStatus.map((row) => (
              <div
                key={row.status}
                className="flex items-center justify-between rounded-xl border border-border p-3 text-sm"
              >
                <span className="font-medium">{row.status}</span>
                <span className="font-display font-bold text-primary">{row.count}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Itinerary Generation Jobs</CardTitle>
            <CardDescription>Queue lifecycle counts across worker executions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {analytics.jobs.byStatus.length === 0 ? (
              <p className="text-sm text-muted-foreground">No generation jobs recorded yet.</p>
            ) : (
              analytics.jobs.byStatus.map((row) => (
                <div
                  key={row.status}
                  className="flex items-center justify-between rounded-xl border border-border p-3 text-sm"
                >
                  <Badge variant={row.status === "FAILED" ? "destructive" : "outline"}>
                    {row.status}
                  </Badge>
                  <span className="font-display font-bold">{row.count}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">External &amp; AI Provider Breakdown (30d)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {analytics.apiUsage.byProvider.length === 0 ? (
            <p className="text-sm text-muted-foreground">No external provider usage logged yet.</p>
          ) : (
            analytics.apiUsage.byProvider.map((p, idx) => (
              <div
                key={`${p.provider}-${p.success}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold uppercase">{p.provider}</span>
                  <Badge variant={p.success ? "success" : "destructive"}>
                    {p.success ? "OK" : "FAILED"}
                  </Badge>
                </div>
                <div className="text-muted-foreground">
                  {p.calls} calls • {p.tokens.toLocaleString()} tokens • ~${p.costUsd.toFixed(5)}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
