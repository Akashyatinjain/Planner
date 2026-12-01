import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading page…</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-72 max-w-full" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-60 rounded-2xl md:col-span-2" />
        <Skeleton className="h-60 rounded-2xl" />
      </div>
    </div>
  );
}
