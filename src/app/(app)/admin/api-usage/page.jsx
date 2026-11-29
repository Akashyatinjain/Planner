import { prisma } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = {
  title: "Admin — API Usage",
};

export default async function AdminApiUsagePage() {
  const logs = await prisma.apiUsageLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { user: { select: { email: true } } },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Recent AI Provider Calls ({logs.length})</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {logs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No AI API calls logged yet.</p>
        ) : (
          logs.map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold uppercase">{log.provider}</span>
                  <span>({log.model})</span>
                  <Badge variant={log.success ? "success" : "destructive"}>
                    {log.success ? "OK" : "ERROR"}
                  </Badge>
                </div>
                <div className="text-muted-foreground">
                  {log.operation} • {log.user?.email || "System"} • {log.latencyMs}ms •{" "}
                  {log.promptTokens + log.completionTokens} tokens
                </div>
              </div>
              <div className="text-right text-muted-foreground">
                <div>~${Number(log.estimatedCostUsd).toFixed(5)}</div>
                <div>{new Date(log.createdAt).toLocaleString()}</div>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
