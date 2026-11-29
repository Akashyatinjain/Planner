import { prisma } from "@/lib/db";
import { placesIntegrationService } from "@/server/integrations/places/places.service";
import { weatherIntegrationService } from "@/server/integrations/weather/weather.service";
import { hotelsIntegrationService } from "@/server/integrations/hotels/hotels.service";
import { transportIntegrationService } from "@/server/integrations/transport/transport.service";

const TIMEZONE_BY_COUNTRY = {
  india: "Asia/Kolkata",
  japan: "Asia/Tokyo",
  thailand: "Asia/Bangkok",
  indonesia: "Asia/Makassar",
  uae: "Asia/Dubai",
  "united arab emirates": "Asia/Dubai",
  singapore: "Asia/Singapore",
  france: "Europe/Paris",
  switzerland: "Europe/Zurich",
  "united kingdom": "Europe/London",
  uk: "Europe/London",
  italy: "Europe/Rome",
};

export function resolveDestinationTimezone(country, explicitTz) {
  if (explicitTz) return explicitTz;
  const key = String(country || "").toLowerCase().trim();
  for (const [k, tz] of Object.entries(TIMEZONE_BY_COUNTRY)) {
    if (key.includes(k)) return tz;
  }
  return "Asia/Kolkata";
}

/**
 * Phases A & B: Destination verification and parallel real travel data retrieval.
 */
export async function verifyAndFetchTravelData({ trip, userId }) {
  const destSearch = await placesIntegrationService.searchDestinations(trip.destinationName, {
    limit: 4,
    userId,
  });

  const primaryCandidate = destSearch.results?.[0] || null;
  const resolvedLat = trip.destinationLat ?? primaryCandidate?.latitude ?? null;
  const resolvedLng = trip.destinationLng ?? primaryCandidate?.longitude ?? null;
  const resolvedCountry = trip.destinationCountry || primaryCandidate?.country || null;
  const resolvedCity = trip.destinationCity || primaryCandidate?.city || null;
  const timezone = resolveDestinationTimezone(
    resolvedCountry,
    trip.timezone || primaryCandidate?.timezone
  );

  // Bounded parallel external retrieval (Places, Weather, Stays estimate, Transport estimate)
  const [placesRes, weatherRes, staysRes, transitRes, curatedDest] = await Promise.all([
    placesIntegrationService.searchNearbyPlaces({
      latitude: resolvedLat,
      longitude: resolvedLng,
      interests: trip.interests || [],
      limit: 28,
      persist: true,
      userId,
      tripId: trip.id,
    }),
    weatherIntegrationService.getWeather({
      latitude: resolvedLat,
      longitude: resolvedLng,
      startDate: trip.startDate,
      endDate: trip.endDate,
      timezone,
      userId,
      tripId: trip.id,
    }),
    hotelsIntegrationService.searchStays({
      destination: trip.destinationName,
      checkIn: trip.startDate,
      checkOut: trip.endDate,
      adults: trip.adultsCount || 2,
      travelStyle: trip.travelStyle || "STANDARD",
      currency: trip.currency || "INR",
    }),
    transportIntegrationService.searchTransport({
      origin: trip.originName,
      destination: trip.destinationName,
      travellers: (trip.adultsCount || 1) + (trip.childrenCount || 0),
      startDate: trip.startDate,
      currency: trip.currency || "INR",
    }),
    prisma.destination.findFirst({
      where: {
        OR: [
          ...(trip.destinationId ? [{ id: trip.destinationId }] : []),
          {
            name: {
              contains: resolvedCity || trip.destinationName.split(",")[0],
              mode: "insensitive",
            },
          },
        ],
      },
      select: {
        id: true,
        name: true,
        country: true,
        avgDailyCostLow: true,
        avgDailyCostMid: true,
        avgDailyCostHigh: true,
        topAttractions: true,
        localFood: true,
      },
    }),
  ]);

  let candidates = (placesRes.places || []).map((p, idx) => ({
    candidateId: p.id || `ext:${p.provider}:${p.externalId || idx}`,
    placeReferenceId: p.id || null,
    externalPlaceId: p.externalId || null,
    provider: p.provider,
    name: p.canonicalName,
    address: p.formattedAddress || trip.destinationName,
    latitude: p.latitude,
    longitude: p.longitude,
    category: p.category || "attraction",
    categories: p.categories || [],
    openingHoursText: p.openingHoursText || null,
    openingHoursJson: p.openingHoursJson || null,
    weeklyClosedDays: p.weeklyClosedDays || [],
    rating: p.rating ?? null,
    reviewCount: p.reviewCount ?? null,
    estimatedDurationMin: p.estimatedDurationMin || 75,
    accessibilitySummary: p.accessibilitySummary || null,
    estimatedCost: 0,
    costBasis: "Estimated free/public admission unless verified at venue",
    sourceUrl: p.sourceUrl || null,
    verificationStatus: p.verificationStatus || "VERIFIED",
    sourceProvider: p.provider,
  }));

  // If external live places returned empty (e.g., offline dev / unconfigured key), supplement
  // cleanly from verified editorial Destination topAttractions / food (labeled ESTIMATED, never fake VERIFIED).
  if (candidates.length === 0 && curatedDest) {
    const editorialAttractions = Array.isArray(curatedDest.topAttractions)
      ? curatedDest.topAttractions
      : [];
    const editorialFood = Array.isArray(curatedDest.localFood) ? curatedDest.localFood : [];

    candidates = [
      ...editorialAttractions.map((item, idx) => ({
        candidateId: `editorial:${curatedDest.id}:attr:${idx}`,
        placeReferenceId: null,
        externalPlaceId: null,
        provider: "curated-editorial-guide",
        name: item.name,
        address: `${curatedDest.name}, ${curatedDest.country}`,
        latitude: resolvedLat != null ? resolvedLat + (idx - 1.5) * 0.012 : null,
        longitude: resolvedLng != null ? resolvedLng + (idx % 2 === 0 ? 0.014 : -0.011) : null,
        category: item.category || "SIGHTSEEING",
        categories: [item.category || "SIGHTSEEING"],
        openingHoursText: null,
        openingHoursJson: null,
        weeklyClosedDays: [],
        rating: null,
        reviewCount: null,
        estimatedDurationMin: 90,
        accessibilitySummary: null,
        estimatedCost: 0,
        costBasis: item.description || "Editorial destination guide highlight (verify local hours/fees)",
        sourceUrl: null,
        verificationStatus: "ESTIMATED",
        sourceProvider: "curated-editorial-guide",
      })),
      ...editorialFood.map((f, idx) => ({
        candidateId: `editorial:${curatedDest.id}:food:${idx}`,
        placeReferenceId: null,
        externalPlaceId: null,
        provider: "curated-editorial-guide",
        name: `${f.name} Dining Stop`,
        address: `${curatedDest.name}, ${curatedDest.country}`,
        latitude: resolvedLat != null ? resolvedLat + (idx * 0.008 - 0.004) : null,
        longitude: resolvedLng != null ? resolvedLng - idx * 0.006 : null,
        category: "FOOD",
        categories: ["FOOD", "Local food"],
        openingHoursText: null,
        openingHoursJson: null,
        weeklyClosedDays: [],
        rating: null,
        reviewCount: null,
        estimatedDurationMin: 60,
        accessibilitySummary: null,
        estimatedCost: 0,
        costBasis: f.note || "Local dining allowance estimate",
        sourceUrl: null,
        verificationStatus: "ESTIMATED",
        sourceProvider: "curated-editorial-guide",
      })),
    ];
  }

  return {
    destination: {
      resolvedLat,
      resolvedLng,
      resolvedCountry,
      resolvedCity,
      timezone,
      ambiguityCandidates: destSearch.results || [],
      source: destSearch.source,
    },
    candidates,
    weather: weatherRes,
    stays: staysRes,
    transport: transitRes,
    curatedDest,
  };
}
