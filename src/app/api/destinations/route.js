import { auth } from "@/lib/auth";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { loadUserDestinationContext, queryDestinationsCatalog } from "@/lib/curated-destinations";

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const sp = url.searchParams;

    const session = await auth().catch(() => null);
    const { context } = await loadUserDestinationContext(session);

    const result = await queryDestinationsCatalog(
      {
        scope: sp.get("scope") || "india",
        q: sp.get("q") || sp.get("search") || "",
        state: sp.get("state") || "all",
        region: sp.get("region") || "all",
        category: sp.get("category") || "all",
        interests: sp.get("interests") || "",
        minBudget: sp.get("minBudget"),
        maxBudget: sp.get("maxBudget"),
        month: sp.get("month") || sp.get("season") || "all",
        days: sp.get("days") || "all",
        minDays: sp.get("minDays"),
        maxDays: sp.get("maxDays"),
        travellerType: sp.get("travellerType") || "all",
        collection: sp.get("collection") || "all",
        sort: sp.get("sort") || "recommended",
        page: sp.get("page") || "1",
        limit: sp.get("limit") || "12",
      },
      context
    );

    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
