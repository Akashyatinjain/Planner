import Link from "next/link";
import { Compass } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandLogo({ href = "/", className = "", showTagline = false }) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2.5 focus-visible:outline-none", className)}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white shadow-sm">
        <Compass className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="flex flex-col">
        <span className="font-display text-lg font-bold leading-none tracking-tight text-foreground">
          TripCraft <span className="text-primary">AI</span>
        </span>
        {showTagline && (
          <span className="mt-0.5 text-[11px] font-medium tracking-wide text-muted-foreground">
            Dream. Plan. Explore.
          </span>
        )}
      </span>
    </Link>
  );
}
