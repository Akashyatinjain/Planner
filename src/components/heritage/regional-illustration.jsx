import { getRegionalTheme } from "@/config/regional-themes";
import { cn } from "@/lib/utils";

/**
 * Renders destination-appropriate vintage Indian gouache artwork with clear illustration
 * labeling (never misrepresented as live photography).
 */
export function RegionalIllustration({
  destination = "",
  regionKey = "",
  src = "",
  alt = "",
  caption = "",
  className = "",
  imgClassName = "",
  showLabel = false,
}) {
  const theme = getRegionalTheme(regionKey || destination);
  const resolvedSrc = src || theme.illustration;
  const resolvedAlt = alt || `${theme.label} — illustrated artwork`;

  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      <img
        src={resolvedSrc}
        alt={resolvedAlt}
        className={cn("h-full w-full object-cover", imgClassName)}
      />
      {showLabel && (
        <span className="absolute bottom-2.5 left-2.5 rounded-full border border-white/25 bg-[#29241F]/70 px-2.5 py-0.5 text-[10px] font-medium tracking-wide text-[#F5EBDD] backdrop-blur-xs">
          {caption || "Gouache Illustration"}
        </span>
      )}
    </div>
  );
}
