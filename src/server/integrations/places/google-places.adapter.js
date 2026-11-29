import { fetchExternalJson } from "@/server/integrations/resilience";
import { canonicalPlaceSchema, destinationCandidateSchema } from "./places.interface";

const GOOGLE_FIELD_MASK =
  "places.id,places.displayName,places.formattedAddress,places.location,places.types,places.regularOpeningHours,places.rating,places.userRatingCount,places.websiteUri,places.accessibilityOptions";

export const googlePlacesAdapter = {
  name: "google-places",

  isConfigured() {
    return Boolean(process.env.GOOGLE_MAPS_SERVER_API_KEY);
  },

  async autocompleteDestinations(query, limit = 6) {
    const key = process.env.GOOGLE_MAPS_SERVER_API_KEY;
    if (!key) return [];

    const { ok, json } = await fetchExternalJson(
      "https://places.googleapis.com/v1/places:searchText",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask":
            "places.id,places.displayName,places.formattedAddress,places.location,places.addressComponents",
        },
        body: JSON.stringify({
          textQuery: query,
          maxResultCount: limit,
        }),
      },
      6000
    );

    if (!ok || !Array.isArray(json?.places)) {
      throw new Error("Google Places destination lookup failed");
    }

    return json.places
      .filter((p) => p.location?.latitude != null && p.location?.longitude != null)
      .map((p) => {
        const comps = p.addressComponents || [];
        const findComp = (t) =>
          comps.find((c) => Array.isArray(c.types) && c.types.includes(t))?.longText || null;
        return destinationCandidateSchema.parse({
          provider: "google-places",
          externalId: p.id,
          name: p.displayName?.text || p.formattedAddress,
          formatted: p.formattedAddress || p.displayName?.text,
          city: findComp("locality") || findComp("administrative_area_level_2"),
          state: findComp("administrative_area_level_1"),
          country: findComp("country"),
          latitude: p.location.latitude,
          longitude: p.location.longitude,
          timezone: null,
          verificationStatus: "VERIFIED",
        });
      });
  },

  async searchNearbyPlaces({ latitude, longitude, interests = [], radiusMeters = 20000, limit = 20 }) {
    const key = process.env.GOOGLE_MAPS_SERVER_API_KEY;
    if (!key) return [];

    const queryParts = interests.length > 0 ? interests.slice(0, 3).join(", ") : "top attractions restaurants";
    const { ok, json } = await fetchExternalJson(
      "https://places.googleapis.com/v1/places:searchText",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": GOOGLE_FIELD_MASK,
        },
        body: JSON.stringify({
          textQuery: `${queryParts}`,
          maxResultCount: Math.min(20, limit),
          locationBias: {
            circle: {
              center: { latitude, longitude },
              radius: Math.min(50000, radiusMeters),
            },
          },
        }),
      },
      8000
    );

    if (!ok || !Array.isArray(json?.places)) {
      throw new Error("Google Places nearby lookup failed");
    }

    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

    return json.places
      .filter((p) => p.location?.latitude != null && p.displayName?.text)
      .map((p) => {
        const hoursDesc = p.regularOpeningHours?.weekdayDescriptions || [];
        return canonicalPlaceSchema.parse({
          provider: "google-places",
          externalId: p.id,
          canonicalName: p.displayName.text,
          formattedAddress: p.formattedAddress || null,
          latitude: p.location.latitude,
          longitude: p.location.longitude,
          category: p.types?.[0] || "tourist_attraction",
          categories: p.types || [],
          openingHoursText: hoursDesc.length ? hoursDesc.join(" | ") : null,
          openingHoursJson: p.regularOpeningHours || null,
          weeklyClosedDays: [],
          rating: p.rating ?? null,
          reviewCount: p.userRatingCount ?? null,
          estimatedDurationMin: 75,
          accessibilitySummary: p.accessibilityOptions?.wheelchairAccessibleEntrance
            ? "Wheelchair accessible entrance"
            : null,
          sourceUrl: p.websiteUri || null,
          verificationStatus: "VERIFIED",
          retrievedAt: nowIso,
          expiresAt: expiresIso,
          attribution: "Powered by Google Places",
        });
      });
  },
};
