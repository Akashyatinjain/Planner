import Link from "next/link";
import { Compass } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandLogo({ href = "/", className = "", showTagline = false }) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-2.5 focus-visible:outline-none",
        className
      )}
    >
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/45 bg-primary text-primary-foreground shadow-sm transition-transform duration-200 group-hover:scale-[1.03]">
        <Compass className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="flex flex-col">
        <span className="flex items-baseline gap-1.5 font-editorial text-xl font-bold leading-none tracking-tight text-foreground">
          TripCraft <span className="text-primary">AI</span>
          <span className="hidden font-hindi text-xs font-normal text-accent sm:inline">
            सफ़र
          </span>
        </span>
        {showTagline && (
          <span className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Dream · Plan · Explore
          </span>
        )}
      </span>
    </Link>
  );
}
