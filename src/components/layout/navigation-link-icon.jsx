"use client";

import { useLinkStatus } from "next/link";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function NavigationLinkIcon({ icon: Icon, className }) {
  const { pending } = useLinkStatus();

  if (pending) {
    return (
      <span role="status" aria-label="Opening page" className="inline-flex shrink-0">
        <LoaderCircle aria-hidden="true" className={cn(className, "motion-safe:animate-spin")} />
      </span>
    );
  }

  return <Icon aria-hidden="true" className={className} />;
}
