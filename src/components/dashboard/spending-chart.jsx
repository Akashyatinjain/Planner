"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { formatMoney } from "@/lib/money";

export function SpendingChart({ data = [], currency = "INR" }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground sm:h-64">
        No recorded travel expenses yet. Add expenses inside a trip to see spending trends.
      </div>
    );
  }

  return (
    <div className="h-56 w-full sm:h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 16 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11 }}
            interval={0}
            angle={-15}
            textAnchor="end"
            height={44}
            className="fill-muted-foreground"
          />
          <YAxis tick={{ fontSize: 11 }} width={56} className="fill-muted-foreground" />
          <Tooltip
            formatter={(value) => formatMoney(value, currency)}
            contentStyle={{
              borderRadius: "12px",
              borderColor: "hsl(var(--border))",
              backgroundColor: "hsl(var(--card))",
              color: "hsl(var(--foreground))",
            }}
          />
          <Bar dataKey="amount" fill="#B65335" radius={[6, 6, 0, 0]} name="Spent" />
          <Bar dataKey="budget" fill="#344C3D" opacity={0.45} radius={[6, 6, 0, 0]} name="Budget" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
