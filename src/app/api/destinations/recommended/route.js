import { auth } from "@/lib/auth";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import {
  getDestinationsSafe,
  loadUserDestinationContext,
} from "@/lib/curated-destinations";
import { scoreDestinations } from "@/lib/recommendations";

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const sp = url.searchParams;
    const session = await auth().catch(() => null);
    const { context } = await loadUserDestinationContext(session);

    const explicitInterests = sp.get("interests")
      ? sp.get("interests").split(",").map((s) => s.trim()).filter(Boolean)
      : [];

    const mergedContext = {
      ...context,
      interests: explicitInterests.length > 0 ? explicitInterests : context.interests || [],
      dailyBudget: sp.get("dailyBudget") ? Number(sp.get("dailyBudget")) : context.dailyBudget,
      month: sp.get("month") || context.month,
      durationDays: sp.get("days") ? Number(sp.get("days")) : context.durationDays,
      travellerType: sp.get("travellerType") || context.travellerType,
    };

    const limit = Math.min(Math.max(Number(sp.get("limit")) || 12, 1), 50);
    const allDestinations = await getDestinationsSafe({ scope: "india" });
    const scored = scoreDestinations(allDestinations, mergedContext);
    const isPersonalized = scored.some((item) => item.isPersonalized);

    return apiSuccess({
      destinations: scored.slice(0, limit),
      total: scored.length,
      isPersonalized,
      basis: isPersonalized
        ? "Weighted match: 35% interest, 25% season, 25% budget, 15% duration"
        : "Diverse curated collection spanning North, South, East, West, Central, Northeast & Islands",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
