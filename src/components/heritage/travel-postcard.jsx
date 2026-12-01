import { Stamp } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Vintage Indian travel postcard wrapper with warm stamp mark and archival border.
 */
export function TravelPostcard({
  regionLabel = "Postcard",
  imageSrc,
  imageAlt = "",
  badgeText,
  children,
  className = "",
}) {
  return (
    <div
      className={cn(
        "postcard-stamp group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/45 hover:shadow-elevated",
        className
      )}
    >
      {imageSrc && (
        <div className="relative aspect-[4/3] overflow-hidden border-b border-border bg-muted">
          <img
            src={imageSrc}
            alt={imageAlt}
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#29241F]/65 via-transparent to-transparent" />
          <div className="absolute left-3 top-3 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F5EBDD]/30 bg-[#29241F]/70 px-2.5 py-0.5 text-[11px] font-medium text-[#F5EBDD] backdrop-blur-xs">
              {regionLabel}
            </span>
          </div>
          {badgeText && (
            <div className="absolute right-3 top-3 flex items-center gap-1 rounded-md border border-accent/60 bg-[#FFF9EF]/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#29241F] shadow-xs">
              <Stamp className="h-3 w-3 text-primary" aria-hidden="true" />
              {badgeText}
            </div>
          )}
        </div>
      )}
      <div className="flex flex-1 flex-col p-4 sm:p-5">{children}</div>
    </div>
  );
}
