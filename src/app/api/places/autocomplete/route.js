import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { autocompleteLocation } from "@/lib/geoapify";

export async function GET(request) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit(`places-ac:${ip}`, 60, 60);
    if (!rl.allowed) {
      return apiError("Rate limit exceeded for location search.", 429);
    }

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") || "";
    const result = await autocompleteLocation(q);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
