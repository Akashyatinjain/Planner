import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function SkeletonLoader({ count = 3, variant = "card", className }) {
  if (variant === "list") {
    return (
      <div className={cn("space-y-3", className)}>
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 rounded-xl border border-border bg-card p-4">
            <Skeleton className="h-12 w-16 shrink-0 rounded-lg bg-muted" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3 bg-muted" />
              <Skeleton className="h-3 w-1/3 bg-muted" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={cn("grid gap-5 sm:grid-cols-2 lg:grid-cols-3", className)}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border border-border bg-card p-4 space-y-3">
          <Skeleton className="aspect-[4/3] w-full rounded-lg bg-muted" />
          <Skeleton className="h-5 w-3/4 bg-muted" />
          <Skeleton className="h-3 w-full bg-muted" />
        </div>
      ))}
    </div>
  );
}
