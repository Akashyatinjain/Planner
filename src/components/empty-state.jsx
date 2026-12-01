import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  withIllustration = false,
  className,
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/70 px-6 py-12 text-center shadow-soft",
        className
      )}
    >
      {withIllustration ? (
        <div className="mb-4 overflow-hidden rounded-xl border border-border bg-muted shadow-xs">
          <img
            src="/illustrations/empty-states/empty-diary.webp"
            alt="Open blank Indian travel diary, compass, and postcard — illustration"
            className="h-32 w-48 object-cover"
          />
        </div>
      ) : (
        Icon && (
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-accent/40 bg-primary/10 text-primary">
            <Icon className="h-7 w-7" aria-hidden="true" />
          </div>
        )
      )}
      <h3 className="font-editorial text-xl font-bold text-foreground">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-md text-sm text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
