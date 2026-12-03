import {
  logProviderCall,
  withCircuitBreaker,
  withSingleflightCache,
} from "@/server/integrations/resilience";
import { placeRepository } from "@/server/repositories/place.repository";
import { geoapifyPlacesAdapter } from "./geoapify.adapter";
import { googlePlacesAdapter } from "./google-places.adapter";

const FALLBACK_CITIES = [
  { formatted: "Mumbai, Maharashtra, India", city: "Mumbai", state: "Maharashtra", country: "India", lat: 19.076, lon: 72.8777, timezone: "Asia/Kolkata" },
  { formatted: "New Delhi, Delhi, India", city: "New Delhi", state: "Delhi", country: "India", lat: 28.6139, lon: 77.209, timezone: "Asia/Kolkata" },
  { formatted: "Bengaluru, Karnataka, India", city: "Bengaluru", state: "Karnataka", country: "India", lat: 12.9716, lon: 77.5946, timezone: "Asia/Kolkata" },
  { formatted: "Manali, Himachal Pradesh, India", city: "Manali", state: "Himachal Pradesh", country: "India", lat: 32.2432, lon: 77.1892, timezone: "Asia/Kolkata" },
  { formatted: "Jaipur, Rajasthan, India", city: "Jaipur", state: "Rajasthan", country: "India", lat: 26.9124, lon: 75.7873, timezone: "Asia/Kolkata" },
  { formatted: "Goa, India", city: "Panaji", state: "Goa", country: "India", lat: 15.2993, lon: 74.124, timezone: "Asia/Kolkata" },
  { formatted: "Rishikesh, Uttarakhand, India", city: "Rishikesh", state: "Uttarakhand", country: "India", lat: 30.0869, lon: 78.2676, timezone: "Asia/Kolkata" },
  { formatted: "Udaipur, Rajasthan, India", city: "Udaipur", state: "Rajasthan", country: "India", lat: 24.5854, lon: 73.7125, timezone: "Asia/Kolkata" },
  { formatted: "Varanasi, Uttar Pradesh, India", city: "Varanasi", state: "Uttar Pradesh", country: "India", lat: 25.3176, lon: 82.9739, timezone: "Asia/Kolkata" },
  { formatted: "Munnar, Kerala, India", city: "Munnar", state: "Kerala", country: "India", lat: 10.0889, lon: 77.0595, timezone: "Asia/Kolkata" },
  { formatted: "Kyoto, Japan", city: "Kyoto", state: "Kansai", country: "Japan", lat: 35.0116, lon: 135.7681, timezone: "Asia/Tokyo" },
  { formatted: "Tokyo, Japan", city: "Tokyo", state: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503, timezone: "Asia/Tokyo" },
  { formatted: "Bali, Indonesia", city: "Ubud", state: "Bali", country: "Indonesia", lat: -8.5069, lon: 115.2625, timezone: "Asia/Makassar" },
  { formatted: "Interlaken, Switzerland", city: "Interlaken", state: "Bern", country: "Switzerland", lat: 46.6863, lon: 7.8632, timezone: "Europe/Zurich" },
  { formatted: "London, United Kingdom", city: "London", state: "England", country: "United Kingdom", lat: 51.5072, lon: -0.1276, timezone: "Europe/London" },
  { formatted: "Paris, France", city: "Paris", state: "Île-de-France", country: "France", lat: 48.8566, lon: 2.3522, timezone: "Europe/Paris" },
  { formatted: "Dubai, United Arab Emirates", city: "Dubai", state: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708, timezone: "Asia/Dubai" },
  { formatted: "Singapore", city: "Singapore", state: "Singapore", country: "Singapore", lat: 1.3521, lon: 103.8198, timezone: "Asia/Singapore" },
];

function getActiveAdapter() {
  const pref = process.env.PLACES_PROVIDER || "auto";
  if (pref === "fixture") return null;
  if (pref === "google" && googlePlacesAdapter.isConfigured()) return googlePlacesAdapter;
  if (pref === "geoapify" && geoapifyPlacesAdapter.isConfigured()) return geoapifyPlacesAdapter;
  if (googlePlacesAdapter.isConfigured()) return googlePlacesAdapter;
  if (geoapifyPlacesAdapter.isConfigured()) return geoapifyPlacesAdapter;
  return null;
}

export const placesIntegrationService = {
  async searchDestinations(query, { limit = 6, userId = null } = {}) {
    const q = String(query || "").trim();
    if (q.length < 2) {
      return { results: [], source: "none", verificationStatus: "UNAVAILABLE" };
    }

    const adapter = getActiveAdapter();
    if (adapter) {
      const cacheKey = `places:dest:${adapter.name}:${q.toLowerCase()}:${limit}`;
      try {
        const results = await withSingleflightCache(cacheKey, 3600 * 12, async () => {
          const started = Date.now();
          try {
            const items = await withCircuitBreaker(adapter.name, () =>
              adapter.autocompleteDestinations(q, limit)
            );
            await logProviderCall({
              userId,
              provider: adapter.name,
              operation: "autocompleteDestinations",
              latencyMs: Date.now() - started,
              success: true,
            });
            return items;
          } catch (err) {
            await logProviderCall({
              userId,
              provider: adapter.name,
              operation: "autocompleteDestinations",
              latencyMs: Date.now() - started,
              success: false,
              errorMessage: err.message,
            });
            throw err;
          }
        });
        return { results, source: adapter.name, verificationStatus: "VERIFIED" };
      } catch {
        // Fall through cleanly to offline curated city catalog
      }
    }

    const lower = q.toLowerCase();
    const matches = FALLBACK_CITIES.filter((c) => c.formatted.toLowerCase().includes(lower)).map(
      (c) => ({
        provider: "curated-catalog",
        externalId: `curated:${c.city.toLowerCase()}`,
        name: c.city,
        formatted: c.formatted,
        city: c.city,
        state: c.state,
        country: c.country,
        latitude: c.lat,
        longitude: c.lon,
        timezone: c.timezone,
        verificationStatus: "ESTIMATED",
      })
    );

    return {
      results: matches,
      source: "curated-catalog",
      verificationStatus: matches.length ? "ESTIMATED" : "UNAVAILABLE",
    };
  },

  async searchNearbyPlaces({ latitude, longitude, interests = [], radiusMeters = 20000, limit = 24, persist = true, userId = null, tripId = null }) {
    if (latitude == null || longitude == null) {
      return { places: [], source: "unavailable", verificationStatus: "UNAVAILABLE" };
    }

    const adapter = getActiveAdapter();
    if (!adapter) {
      return {
        places: [],
        source: "unavailable",
        verificationStatus: "UNAVAILABLE",
        message: "Live places provider credentials are not configured.",
      };
    }

    const cacheKey = `places:near:${adapter.name}:${latitude.toFixed(2)}:${longitude.toFixed(2)}:${interests.slice(0, 4).join(",")}`;
    try {
      const places = await withSingleflightCache(cacheKey, 3600 * 12, async () => {
        const started = Date.now();
        try {
          const items = await withCircuitBreaker(adapter.name, () =>
            adapter.searchNearbyPlaces({ latitude, longitude, interests, radiusMeters, limit })
          );
          await logProviderCall({
            userId,
            tripId,
            provider: adapter.name,
            operation: "searchNearbyPlaces",
            latencyMs: Date.now() - started,
            success: true,
          });
          return items;
        } catch (err) {
          await logProviderCall({
            userId,
            tripId,
            provider: adapter.name,
            operation: "searchNearbyPlaces",
            latencyMs: Date.now() - started,
            success: false,
            errorMessage: err.message,
          });
          throw err;
        }
      });

      if (persist && places.length > 0) {
        const persisted = [];
        for (const p of places.slice(0, 24)) {
          const row = await placeRepository
            .upsertPlaceReference({
              ...p,
              retrievedAt: new Date(p.retrievedAt),
              expiresAt: p.expiresAt ? new Date(p.expiresAt) : null,
            })
            .catch(() => null);
          persisted.push(row ? { ...p, id: row.id } : p);
        }
        return { places: persisted, source: adapter.name, verificationStatus: "VERIFIED" };
      }

      return { places, source: adapter.name, verificationStatus: "VERIFIED" };
    } catch {
      return {
        places: [],
        source: adapter.name,
        verificationStatus: "UNAVAILABLE",
      };
    }
  },

  async getPlaceDetails(placeId) {
    return placeRepository.findById(placeId);
  },
};
