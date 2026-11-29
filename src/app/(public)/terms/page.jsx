export const metadata = {
  title: "Terms & Conditions",
  description: "Terms of service for using TripCraft AI travel planning and collaboration tools.",
};

export default function TermsPage() {
  return (
    <div className="container max-w-3xl py-14 sm:py-20 space-y-6">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Terms &amp; Conditions
      </h1>
      <p className="text-sm text-muted-foreground">Last updated: November 2026</p>

      <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
        <h2 className="font-display text-lg font-semibold text-foreground">1. Informational Estimates</h2>
        <p>
          TripCraft AI provides AI-assisted itinerary suggestions, route optimizations, and cost
          estimates. Estimated prices, opening hours, and travel durations should be verified with
          official operators before purchasing tickets or committing to reservations.
        </p>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
        <h2 className="font-display text-lg font-semibold text-foreground">2. Expense Splitting Ledger</h2>
        <p>
          The expense splitting and settlement calculator is a ledger tool that computes balances
          and suggested reimbursements between group members. TripCraft AI does not process real
          financial transfers or act as a payment processor.
        </p>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
        <h2 className="font-display text-lg font-semibold text-foreground">3. Acceptable Use</h2>
        <p>
          Users are responsible for content uploaded to trip workspaces and for respecting
          role-based permissions when collaborating with other members.
        </p>
      </section>
    </div>
  );
}
