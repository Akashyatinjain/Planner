import { prisma } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = {
  title: "Admin — Reports",
};

export default async function AdminReportsPage() {
  const [tripsByStatus, expenseTotals] = await Promise.all([
    prisma.trip.groupBy({
      by: ["status"],
      _count: { id: true },
    }),
    prisma.expense.aggregate({
      _sum: { convertedAmount: true },
      _count: { id: true },
    }),
  ]);

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Trips by Status</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {tripsByStatus.map((row) => (
            <div
              key={row.status}
              className="flex items-center justify-between rounded-xl border border-border p-3 text-sm"
            >
              <span className="font-medium">{row.status}</span>
              <span className="font-display text-lg font-bold text-primary">{row._count.id}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Platform Expense Ledger Summary</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="rounded-xl border border-border p-4">
            <div className="text-xs text-muted-foreground">Total Recorded Expense Entries</div>
            <div className="mt-1 font-display text-2xl font-bold">{expenseTotals._count.id}</div>
          </div>
          <div className="rounded-xl border border-border p-4">
            <div className="text-xs text-muted-foreground">Aggregate Converted Volume</div>
            <div className="mt-1 font-display text-2xl font-bold text-primary">
              {Number(expenseTotals._sum.convertedAmount || 0).toLocaleString()}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
