import { cacheGet, cacheSet } from "./redis";

const GEOAPIFY_KEY = process.env.GEOAPIFY_API_KEY;

const FALLBACK_CITIES = [
  { formatted: "Mumbai, Maharashtra, India", city: "Mumbai", state: "Maharashtra", country: "India", lat: 19.076, lon: 72.8777 },
  { formatted: "New Delhi, Delhi, India", city: "New Delhi", state: "Delhi", country: "India", lat: 28.6139, lon: 77.209 },
  { formatted: "Bengaluru, Karnataka, India", city: "Bengaluru", state: "Karnataka", country: "India", lat: 12.9716, lon: 77.5946 },
  { formatted: "Manali, Himachal Pradesh, India", city: "Manali", state: "Himachal Pradesh", country: "India", lat: 32.2432, lon: 77.1892 },
  { formatted: "Jaipur, Rajasthan, India", city: "Jaipur", state: "Rajasthan", country: "India", lat: 26.9124, lon: 75.7873 },
  { formatted: "Goa, India", city: "Panaji", state: "Goa", country: "India", lat: 15.2993, lon: 74.124 },
  { formatted: "Rishikesh, Uttarakhand, India", city: "Rishikesh", state: "Uttarakhand", country: "India", lat: 30.0869, lon: 78.2676 },
  { formatted: "Udaipur, Rajasthan, India", city: "Udaipur", state: "Rajasthan", country: "India", lat: 24.5854, lon: 73.7125 },
  { formatted: "Munnar, Kerala, India", city: "Munnar", state: "Kerala", country: "India", lat: 10.0889, lon: 77.0595 },
  { formatted: "Kyoto, Japan", city: "Kyoto", state: "Kansai", country: "Japan", lat: 35.0116, lon: 135.7681 },
  { formatted: "Tokyo, Japan", city: "Tokyo", state: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503 },
  { formatted: "Bali, Indonesia", city: "Ubud", state: "Bali", country: "Indonesia", lat: -8.5069, lon: 115.2625 },
  { formatted: "Interlaken, Switzerland", city: "Interlaken", state: "Bern", country: "Switzerland", lat: 46.6863, lon: 7.8632 },
  { formatted: "Lisbon, Portugal", city: "Lisbon", state: "Lisbon", country: "Portugal", lat: 38.7223, lon: -9.1393 },
  { formatted: "London, United Kingdom", city: "London", state: "England", country: "United Kingdom", lat: 51.5072, lon: -0.1276 },
  { formatted: "Paris, France", city: "Paris", state: "Île-de-France", country: "France", lat: 48.8566, lon: 2.3522 },
  { formatted: "Dubai, United Arab Emirates", city: "Dubai", state: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708 },
  { formatted: "Singapore", city: "Singapore", state: "Singapore", country: "Singapore", lat: 1.3521, lon: 103.8198 },
];

/**
 * Autocomplete destination/origin locations using Geoapify Geocoding API with Redis caching.
 */
export async function autocompleteLocation(query) {
  const q = String(query || "").trim();
  if (q.length < 2) return { results: [], source: "none" };

  const cacheKey = `geoapify:ac:${q.toLowerCase()}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return cached;

  if (GEOAPIFY_KEY) {
    try {
      const url = new URL("https://api.geoapify.com/v1/geocode/autocomplete");
      url.searchParams.set("text", q);
      url.searchParams.set("limit", "6");
      url.searchParams.set("format", "json");
      url.searchParams.set("apiKey", GEOAPIFY_KEY);

      const res = await fetch(url.toString(), { next: { revalidate: 3600 } });
      if (res.ok) {
        const json = await res.json();
        const results = (json.results || []).map((r) => ({
          placeId: r.place_id || null,
          formatted: r.formatted,
          city: r.city || r.town || r.village || r.name || "",
          state: r.state || "",
          country: r.country || "",
          latitude: r.lat,
          longitude: r.lon,
          verified: true,
        }));
        const payload = { results, source: "geoapify" };
        await cacheSet(cacheKey, payload, 3600);
        return payload;
      }
    } catch (err) {
      console.warn("[GEOAPIFY_AUTOCOMPLETE_FALLBACK]", err.message);
    }
  }

  const lower = q.toLowerCase();
  const fallbackMatches = FALLBACK_CITIES.filter((c) =>
    c.formatted.toLowerCase().includes(lower)
  ).map((c) => ({
    placeId: null,
    formatted: c.formatted,
    city: c.city,
    state: c.state,
    country: c.country,
    latitude: c.lat,
    longitude: c.lon,
    verified: false,
  }));

  return { results: fallbackMatches, source: "curated-fallback" };
}

/**
 * Geocode a single place text into coordinates.
 */
export async function geocodeLocation(text) {
  const { results, source } = await autocompleteLocation(text);
  if (results.length > 0) {
    return { ...results[0], source };
  }
  return null;
}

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

/**
 * Fetch real attractions near destination coordinates using Geoapify Places API.
 */
export async function fetchPlacesNear({
  latitude,
  longitude,
  interests = [],
  radiusMeters = 20000,
  limit = 24,
}) {
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) {
    return { places: [], source: "unavailable" };
  }

  const mappedCats = interests
    .map((i) => INTEREST_TO_GEOAPIFY[i])
    .filter(Boolean);
  const categories =
    mappedCats.length > 0
      ? Array.from(new Set(mappedCats.join(",").split(","))).slice(0, 6).join(",")
      : "tourism.attraction,tourism.sights,catering.restaurant,leisure.park";

  const cacheKey = `geoapify:places:${latitude.toFixed(2)}:${longitude.toFixed(2)}:${categories}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return cached;

  if (!GEOAPIFY_KEY) {
    return { places: [], source: "unavailable" };
  }

  try {
    const url = new URL("https://api.geoapify.com/v2/places");
    url.searchParams.set("categories", categories);
    url.searchParams.set("filter", `circle:${longitude},${latitude},${radiusMeters}`);
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("apiKey", GEOAPIFY_KEY);

    const res = await fetch(url.toString());
    if (!res.ok) {
      return { places: [], source: "unavailable" };
    }

    const json = await res.json();
    const places = (json.features || [])
      .filter((f) => f?.properties?.name)
      .map((f) => ({
        placeId: f.properties.place_id || null,
        name: f.properties.name,
        address: f.properties.formatted || f.properties.address_line2 || "",
        categories: f.properties.categories || [],
        latitude: f.properties.lat ?? f.geometry?.coordinates?.[1],
        longitude: f.properties.lon ?? f.geometry?.coordinates?.[0],
        openingHours: f.properties.opening_hours || null,
        website: f.properties.website || null,
        source: "Geoapify Places",
      }));

    const payload = { places, source: "geoapify" };
    await cacheSet(cacheKey, payload, 3600 * 6);
    return payload;
  } catch (err) {
    console.warn("[GEOAPIFY_PLACES_ERROR]", err.message);
    return { places: [], source: "unavailable" };
  }
}
