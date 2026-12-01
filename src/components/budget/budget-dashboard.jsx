"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LineChart,
  Line,
} from "recharts";
import { AlertTriangle, Loader2, Pencil, Save, Lightbulb } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BUDGET_CATEGORIES } from "@/lib/constants";
import { formatMoney, roundMoney } from "@/lib/money";
import { TripCostEstimate } from "./trip-cost-estimate";

export function BudgetDashboard({ trip, categories, expenses, members, canEdit, budgetSummary }) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [allocations, setAllocations] = useState(() => {
    const map = {};
    for (const c of BUDGET_CATEGORIES) {
      const existing = categories.find((x) => x.category === c.value);
      map[c.value] = {
        allocatedAmount: existing ? Number(existing.allocatedAmount) : 0,
        warningThreshold: existing ? existing.warningThreshold : 80,
      };
    }
    return map;
  });

  const travellersCount = Math.max(1, (trip.adultsCount || 1) + (trip.childrenCount || 0));
  const totalBudget = Number(trip.totalBudget || 0);
  const estimatedTotal = Number(trip.estimatedTotalCost || 0);
  const actualTotal = useMemo(
    () => roundMoney(expenses.reduce((sum, e) => sum + Number(e.convertedAmount), 0)),
    [expenses]
  );

  const remainingActual = roundMoney(totalBudget - actualTotal);
  const projectedRemaining = roundMoney(totalBudget - Math.max(actualTotal, estimatedTotal));
  const utilizationPct = totalBudget > 0 ? Math.round((actualTotal / totalBudget) * 100) : 0;
  const estPerPerson = roundMoney(estimatedTotal / travellersCount);
  const actualPerPerson = roundMoney(actualTotal / travellersCount);
  const dailyAverage = roundMoney(actualTotal / Math.max(1, trip.durationDays || 1));

  const categoryBreakdown = useMemo(() => {
    return BUDGET_CATEGORIES.map((cat) => {
      const allocated = allocations[cat.value]?.allocatedAmount || 0;
      const threshold = allocations[cat.value]?.warningThreshold || 80;
      const actual = roundMoney(
        expenses
          .filter((e) => e.category === cat.value)
          .reduce((s, e) => s + Number(e.convertedAmount), 0)
      );
      const pct = allocated > 0 ? Math.round((actual / allocated) * 100) : actual > 0 ? 100 : 0;
      return {
        ...cat,
        allocated,
        actual,
        threshold,
        pct,
      };
    });
  }, [allocations, expenses]);

  const pieData = categoryBreakdown.filter((c) => c.actual > 0);
  const barData = categoryBreakdown.filter((c) => c.allocated > 0 || c.actual > 0);

  const dailySpendingData = useMemo(() => {
    const byDate = new Map();
    for (const e of expenses) {
      const key = new Date(e.expenseDate).toISOString().split("T")[0];
      byDate.set(key, roundMoney((byDate.get(key) || 0) + Number(e.convertedAmount)));
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, amount]) => ({ date, amount }));
  }, [expenses]);

  const memberSpending = useMemo(() => {
    return members.map((m) => {
      const uid = m.userId || m.user?.id;
      const paid = roundMoney(
        expenses
          .filter((e) => e.paidById === uid)
          .reduce((s, e) => s + Number(e.convertedAmount), 0)
      );
      return {
        name: m.user?.name || "Member",
        paid,
      };
    });
  }, [members, expenses]);

  const warnings = useMemo(() => {
    const list = [];
    if (utilizationPct >= 100) {
      list.push("Actual expenses have reached or exceeded your total allocated budget.");
    } else if (utilizationPct >= 90) {
      list.push(`Budget utilization is at ${utilizationPct}% (critical 90% threshold reached).`);
    } else if (utilizationPct >= 75) {
      list.push(`Budget utilization is at ${utilizationPct}% (75% advisory threshold).`);
    }
    for (const c of categoryBreakdown) {
      if (c.allocated > 0 && c.pct >= c.threshold) {
        list.push(`${c.label} spending is at ${c.pct}% of its category allocation.`);
      }
    }
    return list;
  }, [utilizationPct, categoryBreakdown]);

  async function saveCategoryBudgets(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        categories: Object.entries(allocations).map(([category, vals]) => ({
          category,
          allocatedAmount: Number(vals.allocatedAmount) || 0,
          warningThreshold: Number(vals.warningThreshold) || 80,
        })),
      };
      const res = await fetch(`/api/trips/${trip.id}/budget`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        toast.error("Could not update category budgets.");
        return;
      }
      toast.success("Category budgets saved.");
      setEditOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Trip Budget Analytics</h2>
          <p className="text-sm text-muted-foreground">
            Decimal-safe tracking across all 9 travel spending categories.
          </p>
        </div>
        {canEdit && (
          <Button variant="outline" onClick={() => setEditOpen(true)} className="gap-1.5">
            <Pencil className="h-4 w-4" />
            Edit Category Budgets
          </Button>
        )}
      </div>

      {/* Warnings & Affordable Alternatives */}
      {warnings.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 space-y-2 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" />
            Budget Alerts
          </div>
          <ul className="space-y-1 text-xs">
            {warnings.map((w, i) => (
              <li key={i}>• {w}</li>
            ))}
          </ul>
          {projectedRemaining < 0 && (
            <div className="flex items-start gap-2 border-t border-amber-200/70 pt-2 text-xs dark:border-amber-800">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Tip: Ask the AI Travel Assistant to replace paid transfers with public transit or
                swap high-cost activities for free local landmarks to bring projected costs under
                budget.
              </span>
            </div>
          )}
        </div>
      )}

      <TripCostEstimate summary={budgetSummary} />

      {/* KPI metric cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {[
          { label: "Total Allocated Budget", value: formatMoney(totalBudget, trip.currency) },
          { label: "Estimated Trip Cost", value: formatMoney(estimatedTotal, trip.currency) },
          { label: "Actual Expenses", value: formatMoney(actualTotal, trip.currency) },
          { label: "Remaining Actual", value: formatMoney(remainingActual, trip.currency) },
          { label: "Projected Remaining", value: formatMoney(projectedRemaining, trip.currency) },
          { label: "Budget Utilization", value: `${utilizationPct}%` },
          { label: "Estimated / Person", value: formatMoney(estPerPerson, trip.currency) },
          { label: "Actual / Person", value: formatMoney(actualPerPerson, trip.currency) },
          { label: "Daily Average Spend", value: formatMoney(dailyAverage, trip.currency) },
        ].map((metric) => (
          <Card key={metric.label}>
            <CardContent className="p-3.5 sm:p-4">
              <div className="truncate text-xs text-muted-foreground">{metric.label}</div>
              <div className="mt-1 truncate font-display text-lg font-bold tabular-nums text-foreground sm:text-2xl">
                {metric.value}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Recharts Visualizations */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Category Expense Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="h-60 sm:h-64">
            {pieData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Log expenses to view category share.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="actual"
                    nameKey="label"
                    innerRadius={45}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.value} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip formatter={(v) => formatMoney(v, trip.currency)} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Allocated vs. Actual by Category</CardTitle>
          </CardHeader>
          <CardContent className="h-60 sm:h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 8, right: 8, left: -12, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10 }}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={48}
                />
                <YAxis tick={{ fontSize: 10 }} width={52} />
                <RechartsTooltip formatter={(v) => formatMoney(v, trip.currency)} />
                <Bar dataKey="allocated" fill="#344C3D" opacity={0.45} name="Allocated" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actual" fill="#B65335" name="Actual" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daily Spending Trend</CardTitle>
          </CardHeader>
          <CardContent className="h-60 sm:h-64">
            {dailySpendingData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No dated expenses logged yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailySpendingData} margin={{ top: 8, right: 8, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} width={52} />
                  <RechartsTooltip formatter={(v) => formatMoney(v, trip.currency)} />
                  <Line
                    type="monotone"
                    dataKey="amount"
                    stroke="#B65335"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: "#C69B50" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Category Progress Bars + Traveller Breakdown */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Category Allocations &amp; Utilization</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {categoryBreakdown.map((cat) => (
              <div key={cat.value} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">{cat.label}</span>
                  <span className="text-muted-foreground">
                    {formatMoney(cat.actual, trip.currency)} /{" "}
                    {formatMoney(cat.allocated, trip.currency)} ({cat.pct}%)
                  </span>
                </div>
                <Progress
                  value={Math.min(100, cat.pct)}
                  indicatorClassName={
                    cat.pct >= 100
                      ? "bg-destructive"
                      : cat.pct >= cat.threshold
                        ? "bg-amber-500"
                        : "bg-primary"
                  }
                />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Spending by Traveller</CardTitle>
            <CardDescription>Total paid directly per trip member</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {memberSpending.map((m) => (
              <div
                key={m.name}
                className="flex items-center justify-between rounded-xl border border-border p-3 text-sm"
              >
                <span className="font-medium">{m.name}</span>
                <Badge variant="outline">{formatMoney(m.paid, trip.currency)}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Edit Category Budgets Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit Category Budgets</DialogTitle>
            <DialogDescription>
              Allocate spending limits and alert thresholds (%) per category.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveCategoryBudgets} className="space-y-4">
            <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
              {BUDGET_CATEGORIES.map((cat) => (
                <div
                  key={cat.value}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-border/70 p-3 sm:grid-cols-12 sm:items-center sm:border-0 sm:p-0"
                >
                  <Label className="text-xs font-semibold sm:col-span-5 sm:font-medium">
                    {cat.label}
                  </Label>
                  <div className="grid grid-cols-2 gap-2 sm:col-span-7 sm:grid-cols-7">
                    <Input
                      type="number"
                      min="0"
                      placeholder="Amount"
                      className="sm:col-span-4"
                      value={allocations[cat.value]?.allocatedAmount ?? 0}
                      onChange={(e) =>
                        setAllocations((prev) => ({
                          ...prev,
                          [cat.value]: {
                            ...prev[cat.value],
                            allocatedAmount: Number(e.target.value) || 0,
                          },
                        }))
                      }
                    />
                    <div className="flex items-center gap-1.5 sm:col-span-3">
                      <Input
                        type="number"
                        min="10"
                        max="100"
                        value={allocations[cat.value]?.warningThreshold ?? 80}
                        onChange={(e) =>
                          setAllocations((prev) => ({
                            ...prev,
                            [cat.value]: {
                              ...prev[cat.value],
                              warningThreshold: Number(e.target.value) || 80,
                            },
                          }))
                        }
                      />
                      <span className="text-xs text-muted-foreground">%</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving} className="gap-1.5">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Allocations
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
