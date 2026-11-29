import { apiSuccess, handleApiError } from "@/lib/api-response";
import { getDestinationsSafe } from "@/lib/curated-destinations";
import { scoreDestinations } from "@/lib/recommendations";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const country = (searchParams.get("country") || "").trim().toLowerCase();
    const state = (searchParams.get("state") || "").trim().toLowerCase();
    const category = (searchParams.get("category") || "").trim().toLowerCase();
    const collection = (searchParams.get("collection") || "").trim().toLowerCase();
    const season = (searchParams.get("season") || "").trim().toLowerCase();
    const maxBudget = Number(searchParams.get("maxBudget") || 0);
    const maxDays = Number(searchParams.get("maxDays") || 0);
    const minAccessibility = Number(searchParams.get("minAccessibility") || 0);
    const originLat = searchParams.get("originLat") ? Number(searchParams.get("originLat")) : null;
    const originLng = searchParams.get("originLng") ? Number(searchParams.get("originLng")) : null;

    let destinations = await getDestinationsSafe();

    // Fetch current user preferences when signed in for personalized scoring
    let userContext = {
      originLat,
      originLng,
    };

    try {
      const user = await getCurrentUser();
      if (user) {
        const wishlist = await prisma.wishlistItem.findMany({
          where: { userId: user.id },
          select: { destinationId: true },
        });
        userContext = {
          ...userContext,
          interests: user.travelInterests || [],
          dailyBudget: user.defaultBudget ? Number(user.defaultBudget) / 4 : null,
          wishlistDestinationIds: wishlist.map((w) => w.destinationId),
        };
      }
    } catch {
      // Proceed unauthenticated
    }

    // Score first so every result carries recommendationScore & explanation
    destinations = scoreDestinations(destinations, userContext);

    const filtered = destinations.filter((d) => {
      if (q) {
        const haystack = `${d.name} ${d.country} ${d.state || ""} ${d.city || ""} ${d.summary} ${(d.categories || []).join(" ")} ${(d.tags || []).join(" ")}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (country && d.country.toLowerCase() !== country) return false;
      if (state && (d.state || "").toLowerCase() !== state) return false;
      if (category) {
        const cats = (d.categories || []).map((c) => c.toLowerCase());
        if (!cats.some((c) => c.includes(category))) return false;
      }
      if (season) {
        const months = (d.bestMonths || []).map((m) => m.toLowerCase());
        const bestStr = (d.bestSeason || "").toLowerCase();
        if (!months.includes(season) && !bestStr.includes(season)) return false;
      }
      if (maxBudget > 0 && Number(d.avgDailyCostLow) > maxBudget) return false;
      if (maxDays > 0 && Number(d.recommendedDays) > maxDays) return false;
      if (minAccessibility > 0 && Number(d.accessibilityScore) < minAccessibility) return false;

      if (collection) {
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
        if (collection === "hidden-gems" && !cats.includes("hidden gems") && !tags.includes("hidden gems"))
          return false;
      }

      return true;
    });

    return apiSuccess({
      destinations: filtered,
      total: filtered.length,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
