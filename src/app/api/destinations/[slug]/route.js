import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { getDestinationBySlugSafe } from "@/lib/curated-destinations";

export async function GET(_request, { params }) {
  try {
    const { slug } = await params;
    const destination = await getDestinationBySlugSafe(slug);
    if (!destination) {
      return apiError("Destination not found.", 404);
    }
    return apiSuccess({ destination });
  } catch (error) {
    return handleApiError(error);
  }
}
