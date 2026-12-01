import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function HeritageButton({ className, variant = "default", children, ...props }) {
  return (
    <Button
      variant={variant}
      className={cn(
        "relative tracking-wide shadow-soft transition-all duration-200 hover:-translate-y-0.5",
        variant === "default" && "border border-accent/25",
        className
      )}
      {...props}
    >
      {children}
    </Button>
  );
}
