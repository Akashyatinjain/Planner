import { Compass } from "lucide-react";
import { auth } from "@/lib/auth";
import {
  getDestinationsSafe,
  loadUserDestinationContext,
  queryDestinationsCatalog,
} from "@/lib/curated-destinations";
import { scoreDestinations } from "@/lib/recommendations";
import { ExploreClient } from "@/components/explore/explore-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Explore 100 Indian Destinations",
  description:
    "Discover 100 curated tourist destinations across every Indian State and Union Territory with personalized weighted scoring and transparent ₹/day estimates.",
};

function matchesMonth(dest, monthName) {
  const norm = String(monthName || "").toLowerCase();
  return (
    (dest.bestMonths || []).some((m) => m.toLowerCase().includes(norm)) ||
    String(dest.bestSeason || "").toLowerCase().includes(norm)
  );
}

export default async function ExplorePage({ searchParams }) {
  const sp = await searchParams;
  const session = await auth().catch(() => null);
  const { context, savedIds } = await loadUserDestinationContext(session);

  const initialFilters = {
    q: typeof sp?.q === "string" ? sp.q : "",
    state: typeof sp?.state === "string" ? sp.state : "all",
    region: typeof sp?.region === "string" ? sp.region : "all",
    category: typeof sp?.category === "string" ? sp.category : "all",
    maxBudget: typeof sp?.maxBudget === "string" ? sp.maxBudget : "all",
    month: typeof sp?.month === "string" ? sp.month : "all",
    days: typeof sp?.days === "string" ? sp.days : "all",
    travellerType: typeof sp?.travellerType === "string" ? sp.travellerType : "all",
    collection: typeof sp?.collection === "string" ? sp.collection : "all",
    sort: typeof sp?.sort === "string" ? sp.sort : "recommended",
  };

  const [initialListing, fullCatalog] = await Promise.all([
    queryDestinationsCatalog(
      {
        scope: "india",
        ...initialFilters,
        maxBudget: initialFilters.maxBudget !== "all" ? initialFilters.maxBudget : undefined,
        page: Number(sp?.page) || 1,
        limit: 12,
      },
      context
    ),
    getDestinationsSafe({ scope: "india" }),
  ]);

  const scoredAll = scoreDestinations(fullCatalog, context);
  const activeMonth = initialListing.activeMonth;

  const regionCounts = fullCatalog.reduce((acc, item) => {
    const key = item.region || "India";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const highlights = {
    regionCounts,
    recommended: scoredAll.slice(0, 4),
    trending: scoredAll.filter((d) => d.isTrending).slice(0, 4),
    bestThisMonth: scoredAll.filter((d) => matchesMonth(d, activeMonth)).slice(0, 4),
    budget: scoredAll.filter((d) => Number(d.avgDailyCostLow) <= 1700).slice(0, 4),
    hiddenGems: scoredAll
      .filter((d) => d.isHiddenGem || (d.categories || []).includes("Hidden Gems"))
      .slice(0, 4),
    spiritualCulture: scoredAll
      .filter((d) =>
        (d.categories || []).some(
          (c) => c === "Spiritual and Religious" || c === "Cultural Experiences"
        )
      )
      .slice(0, 4),
    adventure: scoredAll
      .filter((d) =>
        (d.categories || []).some((c) => c === "Adventure" || c === "Mountains")
      )
      .slice(0, 4),
  };

  return (
    <div className="container py-8 sm:py-12">
      <div className="mb-8 rounded-2xl border border-border bg-card/85 p-5 shadow-soft sm:p-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>भारत दर्शन · Digital Indian Travel Atlas</span>
            </div>
            <h1 className="font-editorial text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
              Explore Destinations Across India
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Discover 100 curated destinations spanning all 36 States &amp; Union Territories—ranked
              by transparent personal fit alongside realistic daily ₹ expenditure guides.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center sm:w-auto sm:shrink-0">
            <div className="rounded-xl border border-border bg-background/80 px-3 py-2">
              <div className="font-editorial text-xl font-bold text-primary">100</div>
              <div className="text-[11px] text-muted-foreground">Destinations</div>
            </div>
            <div className="rounded-xl border border-border bg-background/80 px-3 py-2">
              <div className="font-editorial text-xl font-bold text-secondary">36</div>
              <div className="text-[11px] text-muted-foreground">States &amp; UTs</div>
            </div>
            <div className="rounded-xl border border-border bg-background/80 px-3 py-2">
              <div className="font-editorial text-xl font-bold text-foreground">7</div>
              <div className="text-[11px] text-muted-foreground">Regions</div>
            </div>
          </div>
        </div>
      </div>

      <ExploreClient
        initialListing={initialListing}
        initialFilters={initialFilters}
        initialSavedIds={savedIds}
        highlights={highlights}
        hasUserInterests={Boolean(context?.interests?.length || context?.dailyBudget)}
      />
    </div>
  );
}
