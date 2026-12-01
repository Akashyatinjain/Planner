"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, Compass, MapPin, Sparkles, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { WishlistButton } from "@/components/explore/wishlist-button";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

export function DestinationCard({ dest, saved = false, compact = false, highlightLabel = null }) {
  const fallbackSrc = dest.fallbackImage || "/illustrations/regions/varanasi.webp";
  const [imgSrc, setImgSrc] = useState(dest.coverImage || fallbackSrc);

  useEffect(() => {
    setImgSrc(dest.coverImage || fallbackSrc);
  }, [dest.coverImage, fallbackSrc]);

  const estimatedTotalBudget = Math.max(
    3000,
    Math.round(Number(dest.avgDailyCostMid || 3800) * Math.max(2, Number(dest.recommendedDays || 3)))
  );
  const planHref = `/trips/new?destination=${encodeURIComponent(`${dest.name}, ${dest.state || dest.country}`)}&days=${dest.recommendedDays || 3}&budget=${estimatedTotalBudget}`;

  const topCategories = (dest.categories || []).slice(0, compact ? 2 : 3);
  const primaryBadge =
    highlightLabel ||
    (dest.isHiddenGem && dest.categories?.includes("Hidden Gems") ? "Hidden Gem" : null) ||
    (dest.isTrending ? "Trending" : null);

  return (
    <article className="postcard-stamp group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-soft transition-all hover:-translate-y-1 hover:border-primary/45 hover:shadow-elevated">
      <div className={cn("relative overflow-hidden bg-muted", compact ? "aspect-[16/10]" : "aspect-[4/3]")}>
        <Link href={`/destinations/${dest.slug}`} className="block h-full w-full">
          <img
            src={imgSrc}
            alt={`${dest.name}, ${dest.state || "India"} landmark view`}
            loading="lazy"
            decoding="async"
            onError={() => {
              if (imgSrc !== fallbackSrc) setImgSrc(fallbackSrc);
            }}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#181B18]/78 via-[#181B18]/15 to-transparent" />
        </Link>

        <div className="pointer-events-none absolute left-3 top-3 flex max-w-[calc(100%-4.5rem)] flex-wrap items-center gap-1.5">
          {dest.region && (
            <Badge className="bg-[#29241F]/85 text-[#FFF9EF] backdrop-blur-xs">
              {dest.region}
            </Badge>
          )}
          {primaryBadge && (
            <Badge variant="accent" className="shadow-xs">
              {primaryBadge}
            </Badge>
          )}
        </div>

        <div className="absolute right-3 top-3 z-10">
          <WishlistButton
            destinationId={dest.id}
            initialSaved={saved}
            iconOnly
            variant="outline"
          />
        </div>

        {dest.isPersonalized && dest.recommendationScore != null && (
          <div className="pointer-events-none absolute bottom-2.5 left-3">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#344C3D]/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#FFF9EF] backdrop-blur-xs">
              <Sparkles className="h-3 w-3 text-[#D6AD6B]" />
              {dest.recommendationScore}% match
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <Link href={`/destinations/${dest.slug}`} className="min-w-0 flex-1">
              <h3 className="truncate font-editorial text-xl font-bold text-foreground transition-colors group-hover:text-primary">
                {dest.name}
              </h3>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="truncate">
                  {dest.state || dest.country}
                </span>
              </p>
            </Link>

            <div className="shrink-0 text-right tabular-nums">
              <div className="text-xs font-semibold text-primary">
                {formatMoney(dest.avgDailyCostLow, dest.currency)}–{formatMoney(dest.avgDailyCostMid, dest.currency)}
              </div>
              <div className="text-[10px] text-muted-foreground">est. / day</div>
            </div>
          </div>

          <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
            {dest.summary}
          </p>

          {topCategories.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {topCategories.map((cat) => (
                <Badge key={cat} variant="muted" className="text-[11px] font-medium">
                  {cat}
                </Badge>
              ))}
            </div>
          )}

          {dest.isPersonalized && dest.recommendationExplanation && (
            <div className="flex items-start gap-1.5 rounded-lg border border-accent/35 bg-primary/8 px-2.5 py-2 text-xs text-foreground">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="line-clamp-2">{dest.recommendationExplanation}</span>
            </div>
          )}
        </div>

        <div className="space-y-3 border-t border-dashed border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium text-foreground/80">
              <Calendar className="h-3.5 w-3.5 text-primary" />
              {dest.recommendedDays} days
            </span>
            <span className="truncate">{dest.bestSeason}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button asChild variant="outline" size="sm" className="w-full justify-center gap-1.5">
              <Link href={`/destinations/${dest.slug}`}>
                <Compass className="h-3.5 w-3.5" />
                Explore
              </Link>
            </Button>
            <Button asChild size="sm" className="w-full justify-center gap-1.5">
              <Link href={planHref}>
                Plan Trip
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}
