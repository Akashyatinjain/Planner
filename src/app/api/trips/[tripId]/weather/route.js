import { requireTripAccess } from "@/lib/authorization";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { getWeatherForLocation } from "@/lib/weather";

export async function GET(_request, { params }) {
  try {
    const { tripId } = await params;
    const { trip } = await requireTripAccess(tripId, "VIEWER");

    const weather = await getWeatherForLocation({
      latitude: trip.destinationLat,
      longitude: trip.destinationLng,
      startDate: trip.startDate,
      endDate: trip.endDate,
    });

    return apiSuccess({ weather });
  } catch (error) {
    return handleApiError(error);
  }
}
