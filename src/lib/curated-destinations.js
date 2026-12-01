import { prisma } from "@/lib/db";
import { getRegionalTheme } from "@/config/regional-themes";
import {
  INDIAN_DESTINATIONS_100,
  getRegionalFallbackImage,
  EXPLORE_CATEGORIES,
  INDIA_REGIONS,
} from "../../prisma/data/indian-destinations";
import { haversineDistanceKm, scoreDestinations } from "@/lib/recommendations";

/**
 * Curated India-100 editorial fallback dataset used automatically if PostgreSQL is cold or unavailable.
 */
export const CURATED_DESTINATIONS_FALLBACK = INDIAN_DESTINATIONS_100;

const CURRENT_MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function enrichDestinationArtwork(dest) {
  if (!dest) return null;
  const theme = getRegionalTheme(`${dest.name} ${dest.state || ""}`);
  const fallbackImage = getRegionalFallbackImage(dest);
  const hasExplicitCover = Boolean(dest.coverImage && String(dest.coverImage).trim());

  return {
    ...dest,
    avgDailyCostLow: Number(dest.avgDailyCostLow || 1600),
    avgDailyCostMid: Number(dest.avgDailyCostMid || 3800),
    avgDailyCostHigh: Number(dest.avgDailyCostHigh || 9000),
    coverImage: hasExplicitCover ? dest.coverImage : fallbackImage,
    fallbackImage,
    galleryImages:
      Array.isArray(dest.galleryImages) && dest.galleryImages.length > 0
        ? dest.galleryImages
        : [hasExplicitCover ? dest.coverImage : fallbackImage],
    regionSubtitle: dest.regionSubtitle || theme.label,
    dataSourceLabel: dest.dataSourceLabel || "TripCraft Editorial India Guide & Wikimedia Commons",
  };
}

const catalogCache = new Map();
const CATALOG_CACHE_TTL_MS = 60 * 1000;

export function invalidateDestinationCatalogCache() {
  catalogCache.clear();
}

export async function getDestinationsSafe(options = {}) {
  const scope = options?.scope || "india";
  const canUseCache = process.env.NODE_ENV !== "test" && !options?.bypassCache;
  const cached = canUseCache ? catalogCache.get(scope) : null;
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  try {
    const where =
      scope === "all"
        ? undefined
        : scope === "global"
          ? { catalogTier: "GLOBAL" }
          : { catalogTier: "INDIA_100" };

    const items = await prisma.destination.findMany({
      where,
      orderBy: [{ isFeatured: "desc" }, { popularityScore: "desc" }, { name: "asc" }],
    });

    if (items.length > 0) {
      const normalized = items.map((d) => enrichDestinationArtwork(d));
      if (canUseCache) {
        catalogCache.set(scope, { items: normalized, expiresAt: Date.now() + CATALOG_CACHE_TTL_MS });
      }
      return normalized;
    }
  } catch {
    // Database unreachable during offline tests or cold build; serve curated India-100 dataset
  }
  return CURATED_DESTINATIONS_FALLBACK.map((d) => enrichDestinationArtwork(d));
}

export async function getDestinationBySlugSafe(slug) {
  try {
    const found = await prisma.destination.findUnique({ where: { slug } });
    if (found) {
      return enrichDestinationArtwork(found);
    }
  } catch {
    // Fallback below
  }
  const fallback = CURATED_DESTINATIONS_FALLBACK.find((d) => d.slug === slug);
  return fallback ? enrichDestinationArtwork(fallback) : null;
}

export async function getNearbyDestinationsSafe(destination, limit = 4) {
  if (!destination) return [];
  const catalog = await getDestinationsSafe({ scope: "india" });
  const explicitSlugs = Array.isArray(destination.nearbyDestinations)
    ? destination.nearbyDestinations.filter((item) => typeof item === "string" && item !== destination.slug)
    : [];

  const bySlug = new Map(catalog.map((d) => [d.slug, d]));
  const selected = [];
  const seen = new Set([destination.slug]);

  for (const slugOrName of explicitSlugs) {
    const match =
      bySlug.get(slugOrName) ||
      catalog.find((d) => d.name.toLowerCase() === String(slugOrName).toLowerCase());
    if (match && !seen.has(match.slug)) {
      selected.push({
        ...match,
        distanceKm: Math.round(
          haversineDistanceKm(destination.latitude, destination.longitude, match.latitude, match.longitude) || 0
        ),
      });
      seen.add(match.slug);
    }
    if (selected.length >= limit) return selected;
  }

  const remaining = catalog
    .filter((d) => !seen.has(d.slug))
    .map((d) => ({
      ...d,
      distanceKm: Math.round(
        haversineDistanceKm(destination.latitude, destination.longitude, d.latitude, d.longitude) ?? 9999
      ),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return [...selected, ...remaining.slice(0, Math.max(0, limit - selected.length))];
}

function matchesSearchText(dest, query) {
  const norm = String(query || "").trim().toLowerCase();
  if (!norm) return true;
  const attractionsText = Array.isArray(dest.topAttractions)
    ? dest.topAttractions.map((a) => `${a?.name || ""} ${a?.category || ""}`).join(" ")
    : "";
  const haystack = [
    dest.name,
    dest.state,
    dest.region,
    dest.city,
    dest.summary,
    dest.description,
    ...(dest.categories || []),
    ...(dest.tags || []),
    attractionsText,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(norm);
}

function matchesMonthOrSeason(dest, monthInput) {
  const norm = String(monthInput || "").trim().toLowerCase();
  if (!norm || norm === "all") return true;
  const seasonMap = {
    winter: ["november", "december", "january", "february"],
    summer: ["march", "april", "may", "june"],
    monsoon: ["july", "august", "september"],
    autumn: ["october", "november"],
    spring: ["february", "march", "april"],
  };
  const targets = seasonMap[norm] || [norm];
  const bestMonths = (dest.bestMonths || []).map((m) => m.toLowerCase());
  const seasonText = String(dest.bestSeason || "").toLowerCase();
  return targets.some(
    (t) => bestMonths.some((bm) => bm.includes(t) || t.includes(bm)) || seasonText.includes(t)
  );
}

function matchesDurationFilter(dest, daysInput, minDaysInput, maxDaysInput) {
  const rec = Number(dest.recommendedDays || 3);
  if (daysInput && daysInput !== "all") {
    const val = String(daysInput).toLowerCase();
    if (val === "weekend" || val === "2-3") return rec <= 3;
    if (val === "4-5") return rec >= 4 && rec <= 5;
    if (val === "6+" || val === "extended") return rec >= 6;
    const numeric = Number(val);
    if (Number.isFinite(numeric)) return Math.abs(rec - numeric) <= 1 || rec <= numeric;
  }
  if (minDaysInput != null && rec < Number(minDaysInput)) return false;
  if (maxDaysInput != null && rec > Number(maxDaysInput)) return false;
  return true;
}

function matchesCategoryFilter(dest, categoryInput) {
  const norm = String(categoryInput || "").trim().toLowerCase();
  if (!norm || norm === "all") return true;
  if (norm === "hidden gems") {
    return Boolean(dest.isHiddenGem) || (dest.categories || []).some((c) => c.toLowerCase().includes("hidden"));
  }
  if (norm === "budget-friendly" || norm === "budget friendly") {
    return (
      Number(dest.avgDailyCostLow || 0) <= 1800 ||
      (dest.categories || []).some((c) => c.toLowerCase().includes("budget"))
    );
  }
  if (norm === "weekend getaways") {
    return (
      Number(dest.recommendedDays || 4) <= 3 &&
      (dest.categories || []).some((c) => c.toLowerCase().includes("weekend"))
    ) || (dest.categories || []).some((c) => c.toLowerCase().includes("weekend"));
  }
  return [...(dest.categories || []), ...(dest.tags || [])].some(
    (entry) => entry.toLowerCase() === norm || entry.toLowerCase().includes(norm)
  );
}

function matchesCollectionFilter(dest, collection, targetMonth) {
  const col = String(collection || "all").toLowerCase();
  if (col === "all") return true;
  if (col === "trending") return Boolean(dest.isTrending) || Boolean(dest.isFeatured);
  if (col === "budget") return Number(dest.avgDailyCostLow || 9999) <= 1800;
  if (col === "hidden-gems") return Boolean(dest.isHiddenGem) || (dest.categories || []).includes("Hidden Gems");
  if (col === "best-month") return matchesMonthOrSeason(dest, targetMonth);
  if (col === "spiritual") return matchesCategoryFilter(dest, "Spiritual and Religious");
  if (col === "adventure") return matchesCategoryFilter(dest, "Adventure");
  if (col === "coastal") return matchesCategoryFilter(dest, "Beaches") || matchesCategoryFilter(dest, "Island Destinations");
  if (col === "mountains") return matchesCategoryFilter(dest, "Mountains") || matchesCategoryFilter(dest, "Hill Stations");
  if (col === "northeast") return String(dest.region || "").toLowerCase() === "northeast";
  return true;
}

/**
 * Queries, filters, scores, sorts, and paginates the India-100 destinations catalog cleanly on the server.
 */
export async function queryDestinationsCatalog(filters = {}, scoringContext = {}) {
  const allCatalog = await getDestinationsSafe({ scope: filters.scope || "india" });
  const activeMonth =
    filters.month && filters.month !== "all"
      ? filters.month
      : CURRENT_MONTH_NAMES[new Date().getMonth()];

  // Extract facets across the whole catalog so dropdowns remain populated consistently
  const stateSet = new Set();
  for (const item of allCatalog) {
    if (item.state) stateSet.add(item.state);
  }

  // Merge user context with query interests/budget/month/duration for dynamic recommendation ranking
  const explicitInterests = Array.isArray(filters.interests)
    ? filters.interests
    : typeof filters.interests === "string" && filters.interests.trim()
      ? filters.interests.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

  const mergedContext = {
    ...scoringContext,
    interests: explicitInterests.length > 0 ? explicitInterests : scoringContext.interests || [],
    dailyBudget: filters.maxBudget ? Number(filters.maxBudget) : scoringContext.dailyBudget,
    month: filters.month && filters.month !== "all" ? filters.month : scoringContext.month,
    durationDays: filters.days && !Number.isNaN(Number(filters.days)) ? Number(filters.days) : scoringContext.durationDays,
    travellerType: filters.travellerType && filters.travellerType !== "all" ? filters.travellerType : scoringContext.travellerType,
  };

  let items = scoreDestinations(allCatalog, mergedContext);
  const isPersonalized = items.some((item) => item.isPersonalized);

  items = items.filter((dest) => {
    if (!matchesSearchText(dest, filters.q)) return false;
    if (filters.state && filters.state !== "all") {
      if (String(dest.state || "").toLowerCase() !== String(filters.state).toLowerCase()) return false;
    }
    if (filters.region && filters.region !== "all") {
      if (String(dest.region || "").toLowerCase() !== String(filters.region).toLowerCase()) return false;
    }
    if (!matchesCategoryFilter(dest, filters.category)) return false;
    if (filters.travellerType && filters.travellerType !== "all") {
      const targetTraveller = String(filters.travellerType).toUpperCase();
      if (Array.isArray(dest.travellerTypes) && !dest.travellerTypes.includes(targetTraveller)) return false;
    }
    if (filters.minBudget != null && filters.minBudget !== "" && Number(dest.avgDailyCostMid) < Number(filters.minBudget)) {
      return false;
    }
    if (filters.maxBudget != null && filters.maxBudget !== "" && Number(dest.avgDailyCostLow) > Number(filters.maxBudget)) {
      return false;
    }
    if (filters.month && filters.month !== "all" && !matchesMonthOrSeason(dest, filters.month)) {
      return false;
    }
    if (!matchesDurationFilter(dest, filters.days, filters.minDays, filters.maxDays)) {
      return false;
    }
    if (!matchesCollectionFilter(dest, filters.collection, activeMonth)) {
      return false;
    }
    return true;
  });

  const sortBy = String(filters.sort || "recommended").toLowerCase();
  if (sortBy === "budget-asc" || sortBy === "budget_low") {
    items.sort((a, b) => Number(a.avgDailyCostLow) - Number(b.avgDailyCostLow));
  } else if (sortBy === "budget-desc" || sortBy === "budget_high") {
    items.sort((a, b) => Number(b.avgDailyCostMid) - Number(a.avgDailyCostMid));
  } else if (sortBy === "name-asc" || sortBy === "name") {
    items.sort((a, b) => String(a.name).localeCompare(String(b.name)));
  } else if (sortBy === "duration-asc") {
    items.sort((a, b) => Number(a.recommendedDays) - Number(b.recommendedDays));
  } else if (sortBy === "month") {
    items.sort((a, b) => {
      const aMatch = Number(matchesMonthOrSeason(a, activeMonth));
      const bMatch = Number(matchesMonthOrSeason(b, activeMonth));
      if (bMatch !== aMatch) return bMatch - aMatch;
      return Number(b.popularityScore || 80) - Number(a.popularityScore || 80);
    });
  }

  const total = items.length;
  const limit = filters.limit === "all" ? Math.max(total, 1) : Math.min(Math.max(Number(filters.limit) || 12, 1), 100);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(Number(filters.page) || 1, 1), totalPages);
  const start = (page - 1) * limit;
  const paginated = items.slice(start, start + limit);

  return {
    destinations: paginated,
    total,
    page,
    limit,
    totalPages,
    hasMore: page < totalPages,
    isPersonalized,
    activeMonth,
    facets: {
      states: Array.from(stateSet).sort(),
      regions: INDIA_REGIONS,
      categories: EXPLORE_CATEGORIES,
    },
  };
}

/**
 * Loads authenticated user profile interests, budget, and wishlist category affinities cleanly without
 * duplicating user queries across Explore SSR and destination API routes.
 */
export async function loadUserDestinationContext(session) {
  if (!session?.user?.id) {
    return { context: {}, savedIds: [] };
  }

  try {
    const [profile, wishlistRows] = await Promise.all([
      prisma.user.findUnique({
        where: { id: session.user.id },
        select: {
          travelInterests: true,
          defaultBudget: true,
          homeCity: true,
        },
      }),
      prisma.wishlistItem.findMany({
        where: { userId: session.user.id },
        include: {
          destination: {
            select: { id: true, categories: true },
          },
        },
      }),
    ]);

    const wishlistCategories = Array.from(
      new Set(wishlistRows.flatMap((w) => w.destination?.categories || []))
    );

    const savedIds = wishlistRows.map((w) => w.destinationId).filter(Boolean);

    return {
      savedIds,
      context: {
        interests: profile?.travelInterests || [],
        dailyBudget: profile?.defaultBudget ? Number(profile.defaultBudget) / 5 : undefined,
        wishlistCategories,
      },
    };
  } catch {
    return { context: {}, savedIds: [] };
  }
}
