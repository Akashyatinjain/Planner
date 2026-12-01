import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import {
  getDestinationBySlugSafe,
  getNearbyDestinationsSafe,
} from "@/lib/curated-destinations";

export async function GET(_request, { params }) {
  try {
    const { slug } = await params;
    const destination = await getDestinationBySlugSafe(slug);
    if (!destination) {
      return apiError("Destination not found.", 404);
    }

    const nearby = await getNearbyDestinationsSafe(destination, 4);
    return apiSuccess({ destination, nearby });
  } catch (error) {
    return handleApiError(error);
  }
}
