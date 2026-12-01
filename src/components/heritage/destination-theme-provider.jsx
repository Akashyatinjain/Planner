"use client";

import { getRegionalTheme } from "@/config/regional-themes";
import { cn } from "@/lib/utils";

/**
 * Applies optional destination-aware regional palette accents (`data-region`)
 * cleanly over wrapped screens without changing interactive component behavior.
 */
export function DestinationThemeProvider({ destination = "", regionKey = "", children, className }) {
  const theme = getRegionalTheme(regionKey || destination);
  return (
    <div data-region={theme.key} className={cn("contents", className)}>
      {children}
    </div>
  );
}
