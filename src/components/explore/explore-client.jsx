"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/lib/api-client";
import {
  ArrowRight,
  Compass,
  Filter,
  Loader2,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Wallet,
  Mountain,
  Gem,
  Landmark,
  X,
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
import { DestinationCard } from "@/components/explore/destination-card";
import { EmptyState } from "@/components/empty-state";
import { cn } from "@/lib/utils";

const MONTHS_AND_SEASONS = [
  "Winter",
  "Summer",
  "Monsoon",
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
];

const BUDGET_OPTIONS = [
  { value: "all", label: "Any daily budget" },
  { value: "1800", label: "Budget (Under ₹1,800/day)" },
  { value: "3500", label: "Moderate (Under ₹3,500/day)" },
  { value: "5500", label: "Comfort (Under ₹5,500/day)" },
  { value: "10000", label: "Luxury (Under ₹10,000/day)" },
];

const DURATION_OPTIONS = [
  { value: "all", label: "Any trip length" },
  { value: "weekend", label: "2–3 Days (Weekend)" },
  { value: "4-5", label: "4–5 Days" },
  { value: "6+", label: "6+ Days (Extended)" },
];

const TRAVELLER_OPTIONS = [
  { value: "all", label: "Any traveller style" },
  { value: "SOLO", label: "Solo Explorer" },
  { value: "COUPLE", label: "Couples" },
  { value: "FAMILY", label: "Family" },
  { value: "FRIENDS", label: "Friends" },
];

const SORT_OPTIONS = [
  { value: "recommended", label: "Sort: Recommended" },
  { value: "budget-asc", label: "Lowest Daily Cost" },
  { value: "budget-desc", label: "Highest Comfort Tier" },
  { value: "month", label: "Best for This Month" },
  { value: "name-asc", label: "Alphabetical (A–Z)" },
  { value: "duration-asc", label: "Shortest Trips First" },
];

const REGION_META = [
  { id: "North", title: "North & Himalayas", blurb: "Ladakh, Himachal, Uttarakhand, Rajasthan, Delhi" },
  { id: "South", title: "South & Coasts", blurb: "Kerala, Karnataka, Tamil Nadu, Telangana, AP" },
  { id: "Northeast", title: "North-East India", blurb: "Meghalaya, Sikkim, Assam, Arunachal, Nagaland" },
  { id: "West", title: "West & Konkan", blurb: "Maharashtra, Goa, Gujarat desert & coastlines" },
  { id: "East", title: "East & Bengal", blurb: "Kolkata, Darjeeling, Odisha beaches & temples" },
  { id: "Central", title: "Central Heartland", blurb: "Khajuraho, Sanchi, Satpura & Bastar waterfalls" },
  { id: "Islands", title: "Archipelago Islands", blurb: "Andaman reefs & turquoise Lakshadweep lagoons" },
];

function ShowcaseRow({ title, hindiLabel, subtitle, icon: Icon, destinations, savedSet, onViewCollection, collectionKey }) {
  if (!destinations || destinations.length === 0) return null;
  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {hindiLabel && <p className="font-hindi text-xs text-primary">{hindiLabel}</p>}
          <h2 className="flex items-center gap-2 font-editorial text-2xl font-bold text-foreground sm:text-3xl">
            {Icon && <Icon className="h-5 w-5 text-primary" aria-hidden="true" />}
            <span>{title}</span>
          </h2>
          {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {collectionKey && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onViewCollection(collectionKey)}
            className="w-fit gap-1.5 text-primary hover:text-primary"
          >
            View full shelf
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {destinations.map((dest) => (
          <DestinationCard
            key={`${collectionKey || "shelf"}-${dest.slug}`}
            dest={dest}
            saved={savedSet.has(dest.id)}
            compact
          />
        ))}
      </div>
    </section>
  );
}

export function ExploreClient({
  initialListing,
  initialFilters,
  initialSavedIds = [],
  highlights,
  hasUserInterests = false,
}) {
  const [filters, setFilters] = useState(initialFilters);
  const [searchInput, setSearchInput] = useState(initialFilters.q || "");
  const [destinations, setDestinations] = useState(initialListing.destinations || []);
  const [meta, setMeta] = useState({
    total: initialListing.total || 0,
    page: initialListing.page || 1,
    totalPages: initialListing.totalPages || 1,
    hasMore: Boolean(initialListing.hasMore),
    isPersonalized: Boolean(initialListing.isPersonalized),
    activeMonth: initialListing.activeMonth || "",
  });
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const savedSet = useMemo(() => new Set(initialSavedIds), [initialSavedIds]);
  const facets = initialListing.facets || { states: [], regions: [], categories: [] };
  const isFirstRender = useRef(true);
  const abortRef = useRef(null);

  const activeFilterCount = [
    filters.region !== "all",
    filters.state !== "all",
    filters.category !== "all",
    filters.maxBudget !== "all",
    filters.month !== "all",
    filters.days !== "all",
    filters.travellerType !== "all",
    filters.collection !== "all",
  ].filter(Boolean).length;

  const hasAnySearchOrFilter = Boolean(filters.q?.trim()) || activeFilterCount > 0 || filters.sort !== "recommended";

  const buildQueryString = useCallback((nextFilters, page = 1) => {
    const params = new URLSearchParams();
    if (nextFilters.q?.trim()) params.set("q", nextFilters.q.trim());
    if (nextFilters.region && nextFilters.region !== "all") params.set("region", nextFilters.region);
    if (nextFilters.state && nextFilters.state !== "all") params.set("state", nextFilters.state);
    if (nextFilters.category && nextFilters.category !== "all") params.set("category", nextFilters.category);
    if (nextFilters.maxBudget && nextFilters.maxBudget !== "all") params.set("maxBudget", nextFilters.maxBudget);
    if (nextFilters.month && nextFilters.month !== "all") params.set("month", nextFilters.month);
    if (nextFilters.days && nextFilters.days !== "all") params.set("days", nextFilters.days);
    if (nextFilters.travellerType && nextFilters.travellerType !== "all") params.set("travellerType", nextFilters.travellerType);
    if (nextFilters.collection && nextFilters.collection !== "all") params.set("collection", nextFilters.collection);
    if (nextFilters.sort && nextFilters.sort !== "recommended") params.set("sort", nextFilters.sort);
    if (page > 1) params.set("page", String(page));
    return params;
  }, []);

  const fetchDestinations = useCallback(
    async (nextFilters, page = 1, append = false) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setLoadError(null);
      setLoading(!append);
      setLoadingMore(append);

      try {
        const apiParams = buildQueryString(nextFilters, page);
        apiParams.set("limit", "12");
        const { data } = await apiRequest(`/api/destinations?${apiParams.toString()}`, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setDestinations((prev) =>
          append ? [...prev, ...(data.destinations || [])] : data.destinations || []
        );
        setMeta((prev) => ({
          total: data.total ?? 0,
          page: data.page ?? page,
          totalPages: data.totalPages ?? 1,
          hasMore: Boolean(data.hasMore),
          isPersonalized: Boolean(data.isPersonalized),
          activeMonth: data.activeMonth || prev.activeMonth,
        }));
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError({ message: error.message, page, append });
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [buildQueryString]
  );

  // Sync URL query params + fetch on filter change (skipping initial SSR frame)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const urlParams = buildQueryString(filters, 1);
    const qs = urlParams.toString();
    const targetUrl = qs ? `/explore?${qs}` : "/explore";
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", targetUrl);
    }

    fetchDestinations(filters, 1, false);
  }, [filters, buildQueryString, fetchDestinations]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Debounce search text cleanly
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) => (prev.q === searchInput ? prev : { ...prev, q: searchInput }));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  function updateFilter(key, value) {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      ...(key === "region" ? { state: "all" } : {}),
    }));
  }

  function resetFilters() {
    setSearchInput("");
    setFilters({
      q: "",
      state: "all",
      region: "all",
      category: "all",
      maxBudget: "all",
      month: "all",
      days: "all",
      travellerType: "all",
      collection: "all",
      sort: "recommended",
    });
  }

  function jumpToCatalogCollection(collectionKey) {
    setFilters((prev) => ({ ...prev, collection: collectionKey }));
    const el = document.getElementById("explore-catalog-grid");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function jumpToRegion(regionId) {
    setFilters((prev) => ({ ...prev, region: regionId, state: "all", collection: "all" }));
    const el = document.getElementById("explore-catalog-grid");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="space-y-10">
      {/* Category Discovery Pill Strip (All 13 Categories) */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => updateFilter("category", "all")}
            className={cn(
              "min-h-[38px] shrink-0 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors",
              filters.category === "all"
                ? "border-primary bg-primary text-primary-foreground shadow-xs"
                : "border-border bg-card text-muted-foreground hover:border-primary/45 hover:text-foreground"
            )}
          >
            All Categories
          </button>
          {facets.categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => updateFilter("category", filters.category === cat ? "all" : cat)}
              className={cn(
                "min-h-[38px] shrink-0 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors",
                filters.category === cat
                  ? "border-primary bg-primary text-primary-foreground shadow-xs"
                  : "border-border bg-card text-muted-foreground hover:border-primary/45 hover:text-foreground"
              )}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Sticky Search & Multi-Facet Filter Bar */}
        <div className="space-y-3 rounded-2xl border border-border bg-card p-3.5 shadow-soft sm:p-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search destinations across India"
                placeholder="Search places, states, mountains, beaches, temples..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-10 pr-9"
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Clear search query"
                  onClick={() => setSearchInput("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
              <Select value={filters.sort} onValueChange={(v) => updateFilter("sort", v)}>
                <SelectTrigger className="w-full min-w-[180px] sm:w-[205px]" aria-label="Sort destinations">
                  <SelectValue placeholder="Sort destinations" />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                type="button"
                variant={filtersOpen || activeFilterCount > 0 ? "default" : "outline"}
                onClick={() => setFiltersOpen((prev) => !prev)}
                className="gap-1.5"
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="ml-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-background px-1 text-[11px] font-bold text-primary">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
            </div>
          </div>

          {/* Detailed Facet Selectors */}
          {(filtersOpen || activeFilterCount > 0) && (
            <div className="grid grid-cols-1 gap-2.5 border-t border-border/70 pt-3 sm:grid-cols-2 lg:grid-cols-6">
              <Select value={filters.region} onValueChange={(v) => updateFilter("region", v)}>
                <SelectTrigger aria-label="Filter by region">
                  <SelectValue placeholder="All Regions" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Regions</SelectItem>
                  {facets.regions.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r} India
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filters.state} onValueChange={(v) => updateFilter("state", v)}>
                <SelectTrigger aria-label="Filter by state or union territory">
                  <SelectValue placeholder="All States & UTs" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All 36 States &amp; UTs</SelectItem>
                  {facets.states.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filters.month} onValueChange={(v) => updateFilter("month", v)}>
                <SelectTrigger aria-label="Filter by travel month or season">
                  <SelectValue placeholder="Best Month / Season" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any Month / Season</SelectItem>
                  {MONTHS_AND_SEASONS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filters.maxBudget} onValueChange={(v) => updateFilter("maxBudget", v)}>
                <SelectTrigger aria-label="Filter by daily budget">
                  <SelectValue placeholder="Daily Budget" />
                </SelectTrigger>
                <SelectContent>
                  {BUDGET_OPTIONS.map((b) => (
                    <SelectItem key={b.value} value={b.value}>
                      {b.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filters.days} onValueChange={(v) => updateFilter("days", v)}>
                <SelectTrigger aria-label="Filter by trip duration">
                  <SelectValue placeholder="Trip Duration" />
                </SelectTrigger>
                <SelectContent>
                  {DURATION_OPTIONS.map((d) => (
                    <SelectItem key={d.value} value={d.value}>
                      {d.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filters.travellerType} onValueChange={(v) => updateFilter("travellerType", v)}>
                <SelectTrigger aria-label="Filter by traveller preference">
                  <SelectValue placeholder="Traveller Style" />
                </SelectTrigger>
                <SelectContent>
                  {TRAVELLER_OPTIONS.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Active Chips + Reset */}
          {(hasAnySearchOrFilter || filters.collection !== "all") && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-border pt-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-muted-foreground">Active:</span>
                {filters.collection !== "all" && (
                  <Badge variant="outline" className="gap-1">
                    Shelf: {filters.collection}
                    <button type="button" onClick={() => updateFilter("collection", "all")} aria-label="Remove shelf filter">
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
                {filters.region !== "all" && (
                  <Badge variant="outline" className="gap-1">
                    {filters.region} India
                    <button type="button" onClick={() => updateFilter("region", "all")} aria-label="Remove region filter">
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
                {filters.state !== "all" && (
                  <Badge variant="outline" className="gap-1">
                    {filters.state}
                    <button type="button" onClick={() => updateFilter("state", "all")} aria-label="Remove state filter">
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
                {filters.category !== "all" && (
                  <Badge variant="outline" className="gap-1">
                    {filters.category}
                    <button type="button" onClick={() => updateFilter("category", "all")} aria-label="Remove category filter">
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
                {filters.month !== "all" && (
                  <Badge variant="outline" className="gap-1">
                    {filters.month}
                    <button type="button" onClick={() => updateFilter("month", "all")} aria-label="Remove month filter">
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
                {filters.maxBudget !== "all" && (
                  <Badge variant="outline" className="gap-1">
                    Under ₹{Number(filters.maxBudget).toLocaleString("en-IN")}/day
                    <button type="button" onClick={() => updateFilter("maxBudget", "all")} aria-label="Remove budget filter">
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
                {filters.days !== "all" && (
                  <Badge variant="outline" className="gap-1">
                    Duration: {filters.days}
                    <button type="button" onClick={() => updateFilter("days", "all")} aria-label="Remove duration filter">
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
                {filters.travellerType !== "all" && (
                  <Badge variant="outline" className="gap-1">
                    {filters.travellerType}
                    <button type="button" onClick={() => updateFilter("travellerType", "all")} aria-label="Remove traveller filter">
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={resetFilters} className="h-7 px-2 text-xs text-primary">
                Reset All Filters
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Curated Discovery Showcases (Visible on default browsing state) */}
      {!hasAnySearchOrFilter && highlights && (
        <div className="space-y-12">
          {/* Section 1: Explore by Region */}
          <section className="space-y-4">
            <div>
              <p className="font-hindi text-xs text-primary">क्षेत्रानुसार यात्रा · Atlas by Geography</p>
              <h2 className="font-editorial text-2xl font-bold text-foreground sm:text-3xl">
                Explore by Region
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7">
              {REGION_META.map((reg) => (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => jumpToRegion(reg.id)}
                  className="group flex flex-col justify-between rounded-xl border border-border bg-card p-3.5 text-left shadow-soft transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-elevated"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-editorial text-lg font-bold text-foreground group-hover:text-primary">
                        {reg.id}
                      </span>
                      <Badge variant="muted" className="tabular-nums text-[11px]">
                        {highlights.regionCounts?.[reg.id] || 0}
                      </Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                      {reg.blurb}
                    </p>
                  </div>
                  <span className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                    Browse <ArrowRight className="h-3 w-3" />
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Section 2: Recommended For You / Diverse Curated Picks */}
          <ShowcaseRow
            title={hasUserInterests ? "Recommended For You" : "Curated Indian Highlights Across Regions"}
            hindiLabel={hasUserInterests ? "आपकी पसंद के अनुसार" : "विविध भारत · Multi-Region Showcase"}
            subtitle={
              hasUserInterests
                ? "Scored transparently across your saved travel interests, budget range, and ideal seasonal window."
                : "Sign in or set travel interests in your profile to unlock personalized interest, budget & seasonal match scoring."
            }
            icon={Sparkles}
            destinations={highlights.recommended}
            savedSet={savedSet}
          />

          {/* Section 3: Trending Destinations */}
          <ShowcaseRow
            title="Trending Destinations in India"
            hindiLabel="लोकप्रिय गंतव्य"
            subtitle="Most requested mountains, sacred ghats, coastlands, and heritage forts right now."
            icon={Compass}
            destinations={highlights.trending}
            savedSet={savedSet}
            onViewCollection={jumpToCatalogCollection}
            collectionKey="trending"
          />

          {/* Section 4: Best to Visit This Month */}
          <ShowcaseRow
            title={`Best to Visit in ${meta.activeMonth || "This Season"}`}
            hindiLabel="इस महीने का श्रेष्ठ मौसम"
            subtitle={`Clear skies, vibrant festivals, and comfortable temperatures matching ${meta.activeMonth || "today's"} window.`}
            icon={Sun}
            destinations={highlights.bestThisMonth}
            savedSet={savedSet}
            onViewCollection={jumpToCatalogCollection}
            collectionKey="best-month"
          />

          {/* Section 5: Budget-Friendly Getaways */}
          <ShowcaseRow
            title="Budget-Friendly Getaways"
            hindiLabel="कम बजट में यादगार सफ़र"
            subtitle="Complete authentic experiences under ₹1,700/day estimated baseline spend."
            icon={Wallet}
            destinations={highlights.budget}
            savedSet={savedSet}
            onViewCollection={jumpToCatalogCollection}
            collectionKey="budget"
          />

          {/* Section 6: Hidden Gems Across India */}
          <ShowcaseRow
            title="Hidden Gems Across India"
            hindiLabel="अनछुए रत्न"
            subtitle="Off-the-beaten-path valleys, living root bridges, river islands, and ancient monoliths."
            icon={Gem}
            destinations={highlights.hiddenGems}
            savedSet={savedSet}
            onViewCollection={jumpToCatalogCollection}
            collectionKey="hidden-gems"
          />

          {/* Section 7: Spiritual & Cultural Trails */}
          <ShowcaseRow
            title="Spiritual & Cultural Trails"
            hindiLabel="आध्यात्मिक और सांस्कृतिक धरोहर"
            subtitle="Sacred river ghats, UNESCO stone temples, monastic libraries, and royal crafts."
            icon={Landmark}
            destinations={highlights.spiritualCulture}
            savedSet={savedSet}
            onViewCollection={jumpToCatalogCollection}
            collectionKey="spiritual"
          />

          {/* Section 8: Adventure & Trekking Spots */}
          <ShowcaseRow
            title="Adventure & Himalayan Peaks"
            hindiLabel="साहसिक यात्रा"
            subtitle="High mountain passes, turquoise diving reefs, river rapids, and ridge treks."
            icon={Mountain}
            destinations={highlights.adventure}
            savedSet={savedSet}
            onViewCollection={jumpToCatalogCollection}
            collectionKey="adventure"
          />
        </div>
      )}

      {/* Full Server-Backed Paginated Atlas Grid */}
      <section id="explore-catalog-grid" className="space-y-5 scroll-mt-24 border-t border-border pt-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-hindi text-xs text-primary">संपूर्ण भारत संग्रह</p>
            <h2 className="font-editorial text-2xl font-bold text-foreground sm:text-3xl">
              {hasAnySearchOrFilter ? "Filtered Destinations" : "Complete India Travel Directory"}
            </h2>
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
            <Filter className="h-3.5 w-3.5 text-primary" />
            <span>
              Showing <strong className="text-foreground">{destinations.length}</strong> of{" "}
              <strong className="text-foreground">{meta.total}</strong> destinations
            </span>
          </div>
        </div>

        {loadError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 p-3">
            <p role="alert" className="text-sm text-destructive">{loadError.message}</p>
            <Button
              variant="outline"
              onClick={() => fetchDestinations(filters, loadError.page, loadError.append)}
            >
              Try again
            </Button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={`skel-${idx}`}
                className="flex h-[420px] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-soft"
              >
                <div className="aspect-[4/3] animate-pulse bg-muted" />
                <div className="space-y-3 p-5">
                  <div className="h-5 w-2/3 animate-pulse rounded bg-muted" />
                  <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
                  <div className="h-10 w-full animate-pulse rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : destinations.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="No Indian destinations match those exact filters"
            description="Try expanding your daily budget ceiling, changing the travel month, or resetting active filters."
            action={
              <Button variant="outline" onClick={resetFilters}>
                Reset All Filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {destinations.map((dest) => (
                <DestinationCard
                  key={`catalog-${dest.slug}`}
                  dest={dest}
                  saved={savedSet.has(dest.id)}
                />
              ))}
            </div>

            {/* Load More Pagination Controls */}
            <div className="flex flex-col items-center justify-center gap-3 pt-4">
              <p className="text-xs text-muted-foreground tabular-nums">
                Displaying {destinations.length} of {meta.total} destinations · Page {meta.page} of{" "}
                {meta.totalPages}
              </p>

              {meta.hasMore && (
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  disabled={loadingMore}
                  onClick={() => fetchDestinations(filters, meta.page + 1, true)}
                  className="min-w-[240px] gap-2 border-primary/40 hover:border-primary hover:bg-primary/5"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading next 12...
                    </>
                  ) : (
                    <>
                      Load More Destinations ({Math.max(0, meta.total - destinations.length)} remaining)
                    </>
                  )}
                </Button>
              )}

              {!meta.hasMore && meta.total > 12 && (
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span>All {meta.total} matching destinations loaded.</span>
                  <Link href="#explore-catalog-grid" className="font-semibold text-primary hover:underline">
                    Back to top ↑
                  </Link>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
