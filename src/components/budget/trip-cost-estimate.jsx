import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

export function TripCostEstimate({ summary, className }) {
  if (!summary) return null;
  const { breakdownMinor: costs, currency } = summary;
  const money = (minor) => formatMoney(minor / 100, currency);
  const mode = summary.intercityMode?.toLowerCase().replaceAll("_", " ");
  const lines = [
    [
      summary.accommodationUsesSavedStays
        ? "Saved accommodation"
        : `Stay · ${summary.nights} nights × ${summary.roomsRequired} rooms`,
      costs.accommodation,
    ],
    [mode ? `Outbound · ${mode}` : "Outbound travel", costs.outboundTransport],
    [mode ? `Return · ${mode}` : "Return travel", costs.returnTransport],
    ["Local transfers", costs.localTransport],
    ["Meals and drinks", costs.food],
    ["Visits and tickets", costs.activities],
    ["Taxes and fees allowance", costs.taxesAndFees],
    [`Contingency · ${summary.emergencyReservePct}%`, costs.emergency],
  ];

  return (
    <section
      className={cn("rounded-2xl border border-border/80 bg-card p-4 shadow-soft", className)}
    >
      <h2 className="text-sm font-semibold">Estimated trip budget</h2>
      <p className="my-1 font-display text-2xl font-bold tabular-nums text-primary">
        {money(summary.estimatedTotalMinor)}
      </p>
      <p className="text-xs text-muted-foreground">
        {money(summary.perPersonMinor)} per person · {summary.totalTravellers} travellers
      </p>
      <dl className="mt-4 space-y-2 text-xs">
        {lines
          .filter(([, cost]) => cost > 0)
          .map(([label, cost]) => (
            <div key={label} className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="whitespace-nowrap font-medium tabular-nums">{money(cost)}</dd>
            </div>
          ))}
        {summary.plannedBudgetMinor > 0 && (
          <>
            <div className="flex justify-between gap-2 border-t border-border pt-2">
              <dt>Group budget</dt>
              <dd className="font-medium tabular-nums">{money(summary.plannedBudgetMinor)}</dd>
            </div>
            <div
              className={cn(
                "flex justify-between gap-2 font-semibold",
                summary.shortfallMinor ? "text-destructive" : "text-primary"
              )}
            >
              <dt>{summary.shortfallMinor ? "Over budget" : "Budget remaining"}</dt>
              <dd className="tabular-nums">{money(Math.abs(summary.remainingMinor))}</dd>
            </div>
          </>
        )}
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        {summary.disclaimer}
        {summary.intercityIsApproximate && " Intercity fares use a rough route allowance."}
        {!summary.includesIntercity && " This estimate covers costs at the destination."}
      </p>
    </section>
  );
}
