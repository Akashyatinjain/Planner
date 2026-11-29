import { adminRepository } from "@/server/repositories/admin.repository";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = {
  title: "Admin — System Audit & Job Logs",
};

export default async function AdminLogsPage({ searchParams }) {
  const sp = await searchParams;
  const page = Number(sp?.page) || 1;
  const action = sp?.action || "";

  const [auditLogs, overview] = await Promise.all([
    adminRepository.listSystemAuditLogs({ page, limit: 40, action }),
    adminRepository.getAnalyticsOverview({ days: 30 }),
  ]);

  return (
    <div className="space-y-6">
      {overview.jobs.recentFailed.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Failed Generation Jobs</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {overview.jobs.recentFailed.map((j) => (
              <div
                key={j.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-red-50/50 p-3 text-xs dark:bg-red-950/20"
              >
                <div>
                  <span className="font-mono font-semibold">Job {j.id.slice(0, 8)}</span> •{" "}
                  <span>{j.errorCode || "ERROR"}</span> — {j.errorMessage}
                </div>
                <div className="text-muted-foreground">
                  Attempts: {j.attempts} • {new Date(j.createdAt).toLocaleString()}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Audit Trail ({auditLogs.total})</CardTitle>
          <CardDescription>
            Security events, authorization changes, and trip mutation audit entries.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {auditLogs.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No audit log entries recorded.</p>
          ) : (
            auditLogs.items.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{log.action}</Badge>
                    <span className="font-medium">
                      {log.entityType}
                      {log.entityId ? ` #${log.entityId.slice(0, 8)}` : ""}
                    </span>
                  </div>
                  <div className="text-muted-foreground">
                    Actor: {log.userId ? log.userId.slice(0, 8) : "System"}
                    {log.tripId ? ` • Trip #${log.tripId.slice(0, 8)}` : ""}
                  </div>
                </div>
                <div className="text-muted-foreground">
                  {new Date(log.createdAt).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
