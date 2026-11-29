import { placesIntegrationService } from "@/server/integrations/places/places.service";

export async function autocompleteLocation(query) {
  const { results, source } = await placesIntegrationService.searchDestinations(query);
  return {
    source,
    results: results.map((r) => ({
      placeId: r.externalId || null,
      formatted: r.formatted,
      city: r.city || "",
      state: r.state || "",
      country: r.country || "",
      latitude: r.latitude,
      longitude: r.longitude,
      timezone: r.timezone || null,
      verified: r.verificationStatus === "VERIFIED",
    })),
  };
}

export async function geocodeLocation(text) {
  const { results, source } = await autocompleteLocation(text);
  if (results.length > 0) {
    return { ...results[0], source };
  }
  return null;
}

export async function fetchPlacesNear({
  latitude,
  longitude,
  interests = [],
  radiusMeters = 20000,
  limit = 24,
}) {
  const res = await placesIntegrationService.searchNearbyPlaces({
    latitude,
    longitude,
    interests,
    radiusMeters,
    limit,
    persist: false,
  });

  return {
    source: res.source,
    places: (res.places || []).map((p) => ({
      placeId: p.externalId || null,
      name: p.canonicalName,
      address: p.formattedAddress || "",
      categories: p.categories || [],
      latitude: p.latitude,
      longitude: p.longitude,
      openingHours: p.openingHoursText || null,
      website: p.sourceUrl || null,
      source: p.attribution || p.provider,
    })),
  };
}
