"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  SlidersHorizontal,
  Sparkles,
  MapPin,
  Calendar,
  Compass,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { WishlistButton } from "@/components/explore/wishlist-button";
import { EmptyState } from "@/components/empty-state";
import { TRAVEL_INTERESTS } from "@/lib/constants";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

const COLLECTIONS = [
  { id: "all", label: "All Destinations" },
  { id: "trending", label: "Trending" },
  { id: "indian", label: "Popular in India" },
  { id: "international", label: "International" },
  { id: "weekend", label: "Weekend Getaways" },
  { id: "budget", label: "Budget-Friendly" },
  { id: "adventure", label: "Adventure" },
  { id: "romantic", label: "Romantic" },
  { id: "family", label: "Family" },
  { id: "hidden-gems", label: "Hidden Gems" },
];

export function ExploreClient({ initialDestinations, initialSavedIds = [], initialCategory = "" }) {
  const [search, setSearch] = useState("");
  const [collection, setCollection] = useState("all");
  const [country, setCountry] = useState("all");
  const [category, setCategory] = useState(initialCategory || "all");
  const [maxBudget, setMaxBudget] = useState("all");
  const [season, setSeason] = useState("all");
  const [minAccessibility, setMinAccessibility] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const savedSet = useMemo(() => new Set(initialSavedIds), [initialSavedIds]);

  const countries = useMemo(
    () => Array.from(new Set(initialDestinations.map((d) => d.country))).sort(),
    [initialDestinations]
  );

  const activeFilterCount = [
    country !== "all",
    category !== "all",
    maxBudget !== "all",
    season !== "all",
    minAccessibility !== "all",
  ].filter(Boolean).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialDestinations.filter((d) => {
      if (q) {
        const hay = `${d.name} ${d.country} ${d.state || ""} ${d.summary} ${(d.categories || []).join(" ")} ${(d.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (country !== "all" && d.country !== country) return false;
      if (category !== "all") {
        const cats = (d.categories || []).map((c) => c.toLowerCase());
        if (!cats.some((c) => c.includes(category.toLowerCase()))) return false;
      }
      if (maxBudget !== "all" && Number(d.avgDailyCostMid) > Number(maxBudget)) return false;
      if (season !== "all") {
        const months = (d.bestMonths || []).map((m) => m.toLowerCase());
        if (!months.includes(season.toLowerCase())) return false;
      }
      if (minAccessibility !== "all" && Number(d.accessibilityScore) < Number(minAccessibility)) {
        return false;
      }
      if (collection !== "all") {
        const tags = (d.tags || []).map((t) => t.toLowerCase());
        const cats = (d.categories || []).map((c) => c.toLowerCase());
        if (collection === "trending" && !d.isTrending) return false;
        if (collection === "indian" && !d.isIndian) return false;
        if (collection === "international" && d.isIndian) return false;
        if (collection === "weekend" && d.recommendedDays > 4 && !tags.includes("weekend getaway"))
          return false;
        if (collection === "budget" && Number(d.avgDailyCostMid) > 5500) return false;
        if (collection === "adventure" && !cats.includes("adventure")) return false;
        if (collection === "romantic" && !tags.includes("romantic")) return false;
        if (collection === "family" && !tags.some((t) => t.includes("family"))) return false;
        if (
          collection === "hidden-gems" &&
          !cats.includes("hidden gems") &&
          !tags.includes("hidden gems")
        ) {
          return false;
        }
      }
      return true;
    });
  }, [initialDestinations, search, collection, country, category, maxBudget, season, minAccessibility]);

  function resetFilters() {
    setSearch("");
    setCollection("all");
    setCountry("all");
    setCategory("all");
    setMaxBudget("all");
    setSeason("all");
    setMinAccessibility("all");
  }

  return (
    <div className="space-y-6">
      {/* Horizontal scrollable collection strip on mobile, wrapping on larger screens */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {COLLECTIONS.map((col) => (
          <button
            key={col.id}
            type="button"
            onClick={() => setCollection(col.id)}
            className={cn(
              "min-h-[38px] shrink-0 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors",
              collection === col.id
                ? "border-primary bg-primary text-primary-foreground shadow-xs"
                : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
            )}
          >
            {col.label}
          </button>
        ))}
      </div>

      {/* Search & Collapsible Mobile Filters */}
      <div className="space-y-3 rounded-2xl border border-border bg-card p-3.5 shadow-soft sm:p-4">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search destinations and places"
              placeholder="Search places..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setFiltersOpen((p) => !p)}
            className="gap-1.5 sm:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            {filtersOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </Button>
        </div>

        <div
          className={cn(
            "grid gap-3 sm:grid-cols-2 lg:grid-cols-4",
            filtersOpen ? "grid" : "hidden sm:grid"
          )}
        >
          <Select value={country} onValueChange={setCountry}>
            <SelectTrigger>
              <SelectValue placeholder="Country" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Countries</SelectItem>
              {countries.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger>
              <SelectValue placeholder="Interest" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Interests</SelectItem>
              {TRAVEL_INTERESTS.map((interest) => (
                <SelectItem key={interest} value={interest}>
                  {interest}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={maxBudget} onValueChange={setMaxBudget}>
            <SelectTrigger>
              <SelectValue placeholder="Daily Budget" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any Budget</SelectItem>
              <SelectItem value="4500">Under ₹4,500 / day</SelectItem>
              <SelectItem value="8000">Under ₹8,000 / day</SelectItem>
              <SelectItem value="15000">Under ₹15,000 / day</SelectItem>
            </SelectContent>
          </Select>

          <Select value={season} onValueChange={setSeason}>
            <SelectTrigger>
              <SelectValue placeholder="Best Month" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any Month</SelectItem>
              {[
                "January",
                "February",
                "March",
                "April",
                "May",
                "June",
                "July",
                "August",
                "September",
                "October",
                "November",
                "December",
              ].map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-primary" />
          <span>
            Showing <strong className="tabular-nums text-foreground">{filtered.length}</strong>{" "}
            destinations
          </span>
        </div>
        {(search || collection !== "all" || activeFilterCount > 0) && (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            Clear all filters
          </Button>
        )}
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No destinations match your filters"
          description="Try widening your budget range, switching months, or clearing the search query."
          action={
            <Button variant="outline" onClick={resetFilters}>
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((dest) => (
            <div
              key={dest.slug}
              className="postcard-stamp group flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-soft transition-all hover:-translate-y-1 hover:border-primary/45 hover:shadow-elevated"
            >
              <Link
                href={`/destinations/${dest.slug}`}
                className="relative aspect-[4/3] overflow-hidden bg-muted"
              >
                <img
                  src={dest.coverImage}
                  alt={`${dest.name} illustration`}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#181B18]/70 via-transparent to-transparent" />
                <div className="absolute left-3 top-3 flex items-center gap-1.5">
                  <Badge className="bg-[#29241F]/80 text-[#FFF9EF]">{dest.country}</Badge>
                  {dest.isTrending && <Badge variant="accent">Featured</Badge>}
                </div>
                <div className="absolute right-3 top-3">
                  <WishlistButton
                    destinationId={dest.id}
                    initialSaved={savedSet.has(dest.id)}
                    iconOnly
                    variant="outline"
                  />
                </div>
              </Link>

                <div className="flex flex-1 flex-col justify-between space-y-4 p-5">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/destinations/${dest.slug}`} className="min-w-0">
                        <h3 className="truncate font-editorial text-xl font-bold group-hover:text-primary">
                          {dest.name}
                        </h3>
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="h-3 w-3 shrink-0 text-primary" />
                          <span className="truncate">
                            {dest.state ? `${dest.state}, ` : ""}
                            {dest.country}
                          </span>
                        </p>
                      </Link>
                      <div className="shrink-0 text-right tabular-nums">
                        <div className="text-xs font-semibold text-primary">
                          ~{formatMoney(dest.avgDailyCostMid, dest.currency)}/day
                        </div>
                        {dest.recommendationScore && (
                          <div className="text-[11px] text-muted-foreground">
                            {dest.recommendationScore}% match
                          </div>
                        )}
                      </div>
                    </div>

                    <p className="line-clamp-2 text-sm text-muted-foreground">{dest.summary}</p>

                    {dest.recommendationExplanation && (
                      <div className="flex items-start gap-1.5 rounded-xl border border-accent/35 bg-primary/8 p-2.5 text-xs text-foreground">
                        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                        <span>{dest.recommendationExplanation}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-border pt-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {dest.recommendedDays}d · {dest.bestSeason}
                    </span>
                    <Link
                      href={`/trips/new?destination=${encodeURIComponent(`${dest.name}, ${dest.country}`)}`}
                      className="font-semibold text-primary hover:underline"
                    >
                      Plan trip →
                    </Link>
                  </div>
                </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
