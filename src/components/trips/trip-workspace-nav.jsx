"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  CalendarDays,
  Map,
  BedDouble,
  Train,
  Wallet,
  Receipt,
  Users,
  FolderOpen,
  Settings,
  Calendar,
  MapPin,
} from "lucide-react";
import { NavigationLinkIcon } from "@/components/layout/navigation-link-icon";
import { Badge } from "@/components/ui/badge";
import { cn, formatDateRange } from "@/lib/utils";
import { TRIP_STATUS_LABELS } from "@/lib/constants";

export function TripWorkspaceNav({ trip, role }) {
  const pathname = usePathname();
  const base = `/trips/${trip.id}`;

  const tabs = [
    { href: base, label: "Overview", icon: LayoutGrid },
    { href: `${base}/itinerary`, label: "Itinerary", icon: CalendarDays },
    { href: `${base}/map`, label: "Map & Routes", icon: Map },
    { href: `${base}/stays`, label: "Stays", icon: BedDouble },
    { href: `${base}/transport`, label: "Transport", icon: Train },
    { href: `${base}/budget`, label: "Budget", icon: Wallet },
    { href: `${base}/expenses`, label: "Expenses", icon: Receipt },
    { href: `${base}/collaborators`, alias: `${base}/members`, label: "Collaborators", icon: Users },
    { href: `${base}/documents`, label: "Documents", icon: FolderOpen },
    { href: `${base}/settings`, label: "Settings", icon: Settings },
  ];

  const statusMeta = TRIP_STATUS_LABELS[trip.status] || { label: trip.status };

  return (
    <div className="mb-6 space-y-4 rounded-2xl border border-border/80 bg-card bg-atlas-grid p-4 shadow-soft sm:p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl font-bold tracking-tight sm:text-2xl">
              {trip.title}
            </h1>
            <Badge>{statusMeta.label}</Badge>
            <Badge variant="outline">{role}</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span>
                {trip.originName} → {trip.destinationName}
              </span>
            </span>
            <span className="flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span>
                {formatDateRange(trip.startDate, trip.endDate)} ({trip.durationDays} days)
              </span>
            </span>
          </div>
        </div>
      </div>

      <nav
        aria-label="Trip workspace sections"
        className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto border-t border-border/70 px-1 pt-3"
      >
        {tabs.map((tab) => {
          const active = pathname === tab.href || (tab.alias && pathname === tab.alias);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                active
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <NavigationLinkIcon icon={tab.icon} className="h-3.5 w-3.5" />
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
