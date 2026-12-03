"use client";

import Link from "next/link";
import {
  Calendar,
  MapPin,
  Users,
  MoreVertical,
  Trash2,
  ExternalLink,
  Pencil,
  Train,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getRegionalTheme } from "@/config/regional-themes";
import { formatDateRange, getInitials } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import { TRIP_STATUS_LABELS } from "@/lib/constants";

export function TripCard({ trip, currentUserId, onDelete, viewMode = "grid" }) {
  const statusInfo = TRIP_STATUS_LABELS[trip.status] || { label: trip.status, tone: "muted" };
  const budget = Number(trip.totalBudget || 0);
  const spent = Number(trip.actualSpent ?? trip.estimatedTotalCost ?? 0);
  const progress = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
  const travellers = (trip.adultsCount || 1) + (trip.childrenCount || 0);
  const regionTheme = getRegionalTheme(trip.destinationName || trip.destinationCity || "");
  const coverSrc =
    trip.coverImage && !trip.coverImage.includes("unsplash.com/photo-1469854523086")
      ? trip.coverImage
      : regionTheme.illustration;

  const memberRecord = (trip.members || []).find((m) => m.userId === currentUserId);
  const isOwner = trip.ownerId === currentUserId;
  const role = trip.currentUserRole || memberRecord?.role;
  const canEdit = isOwner || role === "EDITOR" || role === "OWNER";

  const badgeVariant =
    statusInfo.tone === "success"
      ? "success"
      : statusInfo.tone === "accent"
        ? "accent"
        : statusInfo.tone === "danger"
          ? "destructive"
          : statusInfo.tone === "primary"
            ? "default"
            : "muted";

  if (viewMode === "list") {
    return (
      <div className="journey-ticket flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4 shadow-soft transition-colors hover:border-primary/40 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
          <img
            src={coverSrc}
            alt={trip.title}
            className="h-16 w-20 shrink-0 rounded-lg border border-border object-cover sm:w-24"
          />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/trips/${trip.id}`}
                className="truncate font-editorial text-lg font-bold hover:text-primary"
              >
                {trip.title}
              </Link>
              <Badge variant={badgeVariant}>{statusInfo.label}</Badge>
            </div>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1 truncate">
                <MapPin className="h-3 w-3 shrink-0 text-primary" />
                <span className="truncate">
                  {trip.originName} → {trip.destinationName}
                </span>
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3 shrink-0" />
                {formatDateRange(trip.startDate, trip.endDate)}
              </span>
              <span className="flex items-center gap-1 tabular-nums">
                <Users className="h-3 w-3 shrink-0" />
                {travellers}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-dashed border-border pt-3 sm:flex-row sm:items-center sm:justify-end sm:border-0 sm:pt-0">
          <div className="flex items-center justify-between gap-4 sm:block sm:w-40 sm:space-y-1 sm:text-right">
            <div className="text-xs font-semibold tabular-nums text-foreground">
              {formatMoney(budget, trip.currency)}
            </div>
            <div className="w-28 sm:w-full">
              <Progress value={progress} className="h-1.5" />
            </div>
            <div className="text-[11px] tabular-nums text-muted-foreground">{progress}% used</div>
          </div>

          <Button asChild size="sm" variant="outline" className="w-full sm:w-auto">
            <Link href={`/trips/${trip.id}`}>Open Diary</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="journey-ticket group flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-elevated">
      <div className="flex items-center justify-between border-b border-dashed border-border bg-muted/45 px-4 py-2 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5 font-medium">
          <Train className="h-3 w-3 text-primary" />
          <span className="truncate">{trip.originName} → {trip.destinationName}</span>
        </span>
        <Badge variant={badgeVariant} className="text-[10px]">
          {statusInfo.label}
        </Badge>
      </div>

      <Link href={`/trips/${trip.id}`} className="relative aspect-[16/9] overflow-hidden bg-muted">
        <img
          src={coverSrc}
          alt={trip.title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#181B18]/85 via-[#29241F]/25 to-transparent" />
        <div className="absolute bottom-3 left-3.5 right-3.5 text-[#FFF9EF]">
          <h3 className="truncate font-editorial text-xl font-bold">{trip.title}</h3>
          <p className="flex items-center gap-1 truncate text-xs text-[#F5EBDD]/85">
            <MapPin className="h-3 w-3 shrink-0 text-[#D6AD6B]" />
            {trip.destinationName}
          </p>
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between space-y-4 p-4 sm:p-5">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-primary" />
              {formatDateRange(trip.startDate, trip.endDate)}
            </span>
            <span className="flex items-center gap-1 tabular-nums">
              <Users className="h-3.5 w-3.5" />
              {travellers} {travellers === 1 ? "traveller" : "travellers"}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">Budget ({trip.currency})</span>
              <span className="font-semibold tabular-nums text-foreground">
                {formatMoney(spent, trip.currency)} / {formatMoney(budget, trip.currency)}
              </span>
            </div>
            <Progress
              value={progress}
              indicatorClassName={
                progress > 95 ? "bg-destructive" : progress > 80 ? "bg-accent" : "bg-primary"
              }
            />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-dashed border-border pt-3">
          <div className="flex -space-x-2">
            {(trip.members || []).slice(0, 4).map((m) => (
              <Avatar key={m.id || m.userId} className="h-7 w-7 border-2 border-card">
                <AvatarImage src={m.user?.image || undefined} alt={m.user?.name || "Member"} />
                <AvatarFallback className="text-[10px]">
                  {getInitials(m.user?.name)}
                </AvatarFallback>
              </Avatar>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <Button asChild size="sm" variant="outline" className="gap-1.5">
              <Link href={`/trips/${trip.id}`}>
                View Trip <ExternalLink className="h-3 w-3" />
              </Link>
            </Button>

            {(canEdit || isOwner) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Trip options">
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {canEdit && (
                    <DropdownMenuItem asChild>
                      <Link href={`/trips/${trip.id}/settings`}>
                        <Pencil className="h-3.5 w-3.5" />
                        Edit Trip
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {isOwner && onDelete && (
                    <DropdownMenuItem
                      onClick={() => onDelete(trip.id, trip.title)}
                      className="text-destructive focus:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Trip
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
