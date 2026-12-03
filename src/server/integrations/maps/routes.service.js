import { haversineDistanceKm } from "@/lib/recommendations";
import {
  fetchExternalJson,
  logProviderCall,
  withCircuitBreaker,
  withSingleflightCache,
} from "@/server/integrations/resilience";

const ORS_PROFILES = {
  WALKING: "foot-walking",
  CYCLING: "cycling-regular",
  DRIVING: "driving-car",
};

const GOOGLE_MODES = {
  WALKING: "WALK",
  DRIVING: "DRIVE",
  TRANSIT: "TRANSIT",
};

const FALLBACK_SPEED_KMH = {
  WALKING: 4.5,
  CYCLING: 15,
  DRIVING: 30,
  TRANSIT: 26,
};

function isMountainCorridor(points) {
  // India Himalayan / Western Ghat mountain heuristic flag (elevated road winding lowers speeds)
  return points.some((p) => p.latitude >= 29.5 && p.longitude >= 75 && p.longitude <= 95);
}

function hasValidCoordinates({ latitude, longitude }) {
  return Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) && Math.abs(longitude) <= 180;
}

function hasCompleteMatrix(matrix, size) {
  return Array.isArray(matrix) && matrix.length === size && matrix.every(
    (row) => Array.isArray(row) && row.length === size &&
      row.every((value) => Number.isFinite(value) && value >= 0)
  );
}

async function callOpenRouteServiceMatrix(points, mode) {
  const key = process.env.OPENROUTESERVICE_API_KEY;
  if (!key || points.length > 25) return null;
  const profile = ORS_PROFILES[mode] || "driving-car";

  const { ok, json } = await fetchExternalJson(
    `https://api.openrouteservice.org/v2/matrix/${profile}`,
    {
      method: "POST",
      headers: {
        Authorization: key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        locations: points.map((p) => [p.longitude, p.latitude]),
        metrics: ["distance", "duration"],
        units: "km",
      }),
    },
    8000
  );

  if (!ok || !hasCompleteMatrix(json?.distances, points.length) || !hasCompleteMatrix(json?.durations, points.length)) {
    throw new Error("OpenRouteService returned an incomplete route matrix");
  }

  return {
    distancesKm: json.distances.map((row) =>
      row.map((d) => Math.round(d * 100) / 100)
    ),
    durationsMin: json.durations.map((row) =>
      row.map((s) => Math.round(s / 60))
    ),
    method: "openrouteservice",
    verificationStatus: "VERIFIED",
    isApproximate: false,
  };
}

async function callGoogleRoutesMatrix(points, mode) {
  const key = process.env.GOOGLE_MAPS_SERVER_API_KEY;
  if (!key || points.length > 25) return null;
  const travelMode = GOOGLE_MODES[mode];

  const waypoints = points.map((p) => ({
    waypoint: { location: { latLng: { latitude: p.latitude, longitude: p.longitude } } },
  }));

  const { ok, json } = await fetchExternalJson(
    "https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "originIndex,destinationIndex,distanceMeters,duration,condition,status",
      },
      body: JSON.stringify({
        origins: waypoints,
        destinations: waypoints,
        travelMode,
      }),
    },
    8000
  );

  if (!ok || !Array.isArray(json)) {
    throw new Error("Google Routes matrix failed");
  }

  const n = points.length;
  const emptyMatrix = () => Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : null))
  );
  const distancesKm = emptyMatrix();
  const durationsMin = emptyMatrix();

  for (const item of json) {
    // Protobuf JSON can omit index zero and zero-valued distances.
    const { originIndex: i = 0, destinationIndex: j = 0 } = item;
    if (!Number.isInteger(i) || !Number.isInteger(j) || i < 0 || i >= n || j < 0 || j >= n || i === j) continue;
    if (item.condition !== "ROUTE_EXISTS" || item.status?.code) continue;
    const distance = item.distanceMeters ?? 0;
    const seconds = /^\d+(?:\.\d+)?s$/.test(item.duration) ? Number(item.duration.slice(0, -1)) : NaN;
    if (!Number.isFinite(distance) || distance < 0 || !Number.isFinite(seconds)) continue;
    distancesKm[i][j] = Math.round(distance / 10) / 100;
    durationsMin[i][j] = Math.ceil(seconds / 60);
  }
  if (!hasCompleteMatrix(distancesKm, n) || !hasCompleteMatrix(durationsMin, n)) {
    throw new Error("Google Routes returned an incomplete route matrix");
  }

  return {
    distancesKm,
    durationsMin,
    method: "google-routes",
    verificationStatus: "VERIFIED",
    isApproximate: false,
  };
}

export const routesIntegrationService = {
  async computeMatrix(points, mode = "DRIVING", { userId = null, tripId = null } = {}) {
    if (!points.every(hasValidCoordinates)) throw new RangeError("Route points require valid coordinates.");
    const n = points.length;
    if (n <= 1) {
      return {
        distancesKm: n ? [[0]] : [],
        durationsMin: n ? [[0]] : [],
        method: "single-stop",
        verificationStatus: "VERIFIED",
        isApproximate: false,
      };
    }

    const pref = process.env.ROUTES_PROVIDER || "auto";
    const useGoogle =
      (pref === "google" || pref === "auto") && Boolean(process.env.GOOGLE_MAPS_SERVER_API_KEY);
    const useOrs =
      (pref === "openrouteservice" || pref === "auto") &&
      Boolean(process.env.OPENROUTESERVICE_API_KEY);

    const providers = [];
    const googleLimit = mode === "TRANSIT" ? 10 : 25;
    if (n <= googleLimit && GOOGLE_MODES[mode] && useGoogle) providers.push(["google-routes", callGoogleRoutesMatrix]);
    if (n <= 25 && mode !== "TRANSIT" && useOrs) providers.push(["openrouteservice", callOpenRouteServiceMatrix]);

    for (const [providerName, callMatrix] of providers) {
      const cacheKey = `routes:matrix:v2:${providerName}:${mode}:${points
        .map((p) => `${p.latitude.toFixed(4)},${p.longitude.toFixed(4)}`)
        .join("|")}`;

      try {
        return await withSingleflightCache(cacheKey, 3600 * 6, async () => {
          const started = Date.now();
          try {
            const data = await withCircuitBreaker(providerName, () => callMatrix(points, mode));
            await logProviderCall({
              userId,
              tripId,
              provider: providerName,
              operation: "routeMatrix",
              latencyMs: Date.now() - started,
              success: true,
            });
            return data;
          } catch (err) {
            await logProviderCall({
              userId,
              tripId,
              provider: providerName,
              operation: "routeMatrix",
              latencyMs: Date.now() - started,
              success: false,
              errorMessage: err.message,
            });
            throw err;
          }
        });
      } catch {
        // Explicit labeled approximate estimate below
      }
    }

    // Explicitly flagged straight-line tortuosity fallback (NEVER presented as live road distance)
    const mountain = isMountainCorridor(points);
    const speed = mountain
      ? Math.min(FALLBACK_SPEED_KMH[mode] || 28, 22)
      : FALLBACK_SPEED_KMH[mode] || 28;
    const tortuosity = mode === "WALKING" ? 1.15 : mountain ? 1.45 : 1.25;

    const distancesKm = Array.from({ length: n }, () => Array(n).fill(0));
    const durationsMin = Array.from({ length: n }, () => Array(n).fill(0));

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const straight = haversineDistanceKm(
          points[i].latitude,
          points[i].longitude,
          points[j].latitude,
          points[j].longitude
        );
        const dist = Math.round((straight ?? 0) * tortuosity * 100) / 100;
        distancesKm[i][j] = dist;
        durationsMin[i][j] = Math.max(2, Math.round((dist / speed) * 60));
      }
    }

    return {
      distancesKm,
      durationsMin,
      method: "haversine-approximate",
      verificationStatus: "ESTIMATED",
      isApproximate: true,
      disclaimer:
        "Live road matrix provider unavailable; distances and durations use approximate road-tortuosity estimates.",
    };
  },

  async computePolyline(points, mode = "DRIVING") {
    if (points.length < 2 || !points.every(hasValidCoordinates)) return null;

    const key = process.env.OPENROUTESERVICE_API_KEY;
    const pref = process.env.ROUTES_PROVIDER || "auto";
    const profile = ORS_PROFILES[mode];

    if (key && profile && (pref === "auto" || pref === "openrouteservice")) {
      try {
        const { ok, json } = await fetchExternalJson(
          `https://api.openrouteservice.org/v2/directions/${profile}/geojson`,
          {
            method: "POST",
            headers: {
              Authorization: key,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              coordinates: points.map((p) => [p.longitude, p.latitude]),
            }),
          },
          8000
        );
        const coords = ok ? json?.features?.[0]?.geometry?.coordinates : null;
        if (Array.isArray(coords) && coords.length >= 2 && coords.every(
          (point) => Array.isArray(point) && hasValidCoordinates({ longitude: point[0], latitude: point[1] })
        )) {
          return {
            type: "LineString",
            coordinates: coords,
            method: "openrouteservice",
            verificationStatus: "VERIFIED",
            isApproximate: false,
          };
        }
      } catch {
        // Fallback below
      }
    }

    return {
      type: "LineString",
      coordinates: points.map((p) => [p.longitude, p.latitude]),
      method: "straight-line-approximate",
      verificationStatus: "ESTIMATED",
      isApproximate: true,
    };
  },
};
