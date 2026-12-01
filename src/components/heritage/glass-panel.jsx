import { cn } from "@/lib/utils";

/**
 * Warm translucent Sandstone glass container intended exclusively over cinematic hero artwork.
 */
export function GlassPanel({ className, children, ...props }) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[#DCCDBA]/55 bg-[#FFF9EF]/90 text-[#29241F] shadow-elevated backdrop-blur-md dark:border-[#3D443B]/80 dark:bg-[#242923]/90 dark:text-[#F5EBDD]",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
