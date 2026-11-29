import * as React from "react";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary/10 text-primary dark:bg-emerald-950/80 dark:text-emerald-300",
        secondary: "border-transparent bg-secondary/10 text-secondary dark:bg-teal-950/80 dark:text-teal-300",
        accent: "border-transparent bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
        success: "border-transparent bg-green-100 text-green-800 dark:bg-green-950/70 dark:text-green-300",
        destructive: "border-transparent bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300",
        outline: "border-border text-foreground",
        muted: "border-transparent bg-muted text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function Badge({ className, variant, ...props }) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
