import { fetchExternalJson } from "@/server/integrations/resilience";
import { canonicalPlaceSchema, destinationCandidateSchema } from "./places.interface";

const INTEREST_TO_GEOAPIFY = {
  Nature: "natural,leisure.park",
  Mountains: "natural.mountain,natural",
  Beaches: "beach,natural.water",
  History: "heritage,tourism.sights.castle",
  Culture: "entertainment.museum,tourism.attraction",
  "Religious places": "religion",
  "Local food": "catering.restaurant,catering.cafe",
  Shopping: "commercial.shopping_mall,commercial.marketplace",
  Nightlife: "catering.bar,entertainment.nightclub",
  Adventure: "sport,tourism.attraction",
  Wildlife: "natural.protected_area,entertainment.zoo",
  Photography: "tourism.sights,tourism.attraction",
  Relaxation: "leisure.spa,leisure.park",
};

export const geoapifyPlacesAdapter = {
  name: "geoapify",

  isConfigured() {
    return Boolean(process.env.GEOAPIFY_API_KEY);
  },

  async autocompleteDestinations(query, limit = 6) {
    const key = process.env.GEOAPIFY_API_KEY;
    if (!key) return [];

    const url = new URL("https://api.geoapify.com/v1/geocode/autocomplete");
    url.searchParams.set("text", query);
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("format", "json");
    url.searchParams.set("apiKey", key);

    const { ok, json } = await fetchExternalJson(url.toString(), {}, 6000);
    if (!ok || !Array.isArray(json?.results)) {
      throw new Error("Geoapify autocomplete failed");
    }

    return json.results
      .filter((r) => typeof r.lat === "number" && typeof r.lon === "number")
      .map((r) =>
        destinationCandidateSchema.parse({
          provider: "geoapify",
          externalId: r.place_id ? String(r.place_id) : `${r.lat},${r.lon}`,
          name: r.city || r.town || r.name || r.formatted,
          formatted: r.formatted,
          city: r.city || r.town || r.village || null,
          state: r.state || null,
          country: r.country || null,
          latitude: r.lat,
          longitude: r.lon,
          timezone: r.timezone?.name || null,
          verificationStatus: "VERIFIED",
        })
      );
  },

  async searchNearbyPlaces({ latitude, longitude, interests = [], radiusMeters = 20000, limit = 24 }) {
    const key = process.env.GEOAPIFY_API_KEY;
    if (!key) return [];

    const mapped = interests.map((i) => INTEREST_TO_GEOAPIFY[i]).filter(Boolean);
    const categories =
      mapped.length > 0
        ? Array.from(new Set(mapped.join(",").split(","))).slice(0, 6).join(",")
        : "tourism.attraction,tourism.sights,catering.restaurant,leisure.park";

    const url = new URL("https://api.geoapify.com/v2/places");
    url.searchParams.set("categories", categories);
    url.searchParams.set("filter", `circle:${longitude},${latitude},${radiusMeters}`);
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("apiKey", key);

    const { ok, json } = await fetchExternalJson(url.toString(), {}, 8000);
    if (!ok || !Array.isArray(json?.features)) {
      throw new Error("Geoapify places lookup failed");
    }

    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + 12 * 3600 * 1000).toISOString();

    return json.features
      .filter((f) => f?.properties?.name && Array.isArray(f?.geometry?.coordinates))
      .map((f) => {
        const p = f.properties;
        const [lon, lat] = f.geometry.coordinates;
        return canonicalPlaceSchema.parse({
          provider: "geoapify",
          externalId: String(p.place_id || `${lat.toFixed(5)}_${lon.toFixed(5)}`),
          canonicalName: p.name,
          formattedAddress: p.formatted || p.address_line2 || null,
          city: p.city || null,
          state: p.state || null,
          country: p.country || null,
          latitude: lat,
          longitude: lon,
          timezone: p.timezone?.name || null,
          category: p.categories?.[0] || "attraction",
          categories: p.categories || [],
          openingHoursText: p.opening_hours || null,
          openingHoursJson: p.opening_hours ? { raw: p.opening_hours } : null,
          weeklyClosedDays: [],
          rating: null,
          reviewCount: null,
          estimatedDurationMin: 75,
          accessibilitySummary: p.wheelchair ? String(p.wheelchair) : null,
          sourceUrl: p.website || null,
          verificationStatus: "VERIFIED",
          retrievedAt: nowIso,
          expiresAt: expiresIso,
          attribution: "Places data © Geoapify / OpenStreetMap contributors",
        });
      });
  },
};
