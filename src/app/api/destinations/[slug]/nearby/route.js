import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import {
  getDestinationBySlugSafe,
  getNearbyDestinationsSafe,
} from "@/lib/curated-destinations";

export async function GET(request, { params }) {
  try {
    const { slug } = await params;
    const destination = await getDestinationBySlugSafe(slug);
    if (!destination) {
      return apiError("Destination not found.", 404);
    }

    const url = new URL(request.url);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 4, 1), 12);
    const nearby = await getNearbyDestinationsSafe(destination, limit);

    return apiSuccess({
      source: { slug: destination.slug, name: destination.name },
      nearby,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
