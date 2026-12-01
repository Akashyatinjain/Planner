import { cn } from "@/lib/utils";

/**
 * Indian Railway Ticket inspired bordered journey card with dashed perforation divider.
 */
export function JourneyTicket({ ticketCode, statusBadge, headerLeft, children, footer, className }) {
  return (
    <article
      className={cn(
        "journey-ticket flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-soft transition-all duration-200 hover:border-primary/40 hover:shadow-elevated",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-border bg-muted/45 px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          {headerLeft}
          {ticketCode && (
            <span className="font-mono text-[10px] uppercase tracking-widest text-primary">
              {ticketCode}
            </span>
          )}
        </div>
        {statusBadge}
      </div>

      <div className="flex-1 p-4 sm:p-5">{children}</div>

      {footer && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-border bg-muted/25 px-4 py-2.5">
          {footer}
        </div>
      )}
    </article>
  );
}
