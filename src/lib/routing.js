import { haversineDistanceKm } from "./recommendations";
import { cacheGet, cacheSet } from "./redis";

const ORS_KEY = process.env.OPENROUTESERVICE_API_KEY;

const ORS_PROFILES = {
  WALKING: "foot-walking",
  CYCLING: "cycling-regular",
  DRIVING: "driving-car",
};

const FALLBACK_SPEED_KMH = {
  WALKING: 4.5,
  CYCLING: 15,
  DRIVING: 30,
};

/**
 * Fetch distance (km) and duration (minutes) NxN matrices for a list of coordinate stops.
 * Falls back gracefully to Haversine approximations when OpenRouteService is unavailable.
 */
export async function fetchDistanceDurationMatrix(points, mode = "DRIVING") {
  const n = points.length;
  if (n <= 1) {
    return {
      distancesKm: [[0]],
      durationsMin: [[0]],
      method: "haversine-approximate",
      isApproximate: true,
    };
  }

  const profile = ORS_PROFILES[mode] || "driving-car";

  if (ORS_KEY && n <= 25) {
    try {
      const cacheKey = `ors:matrix:${profile}:${points
        .map((p) => `${p.latitude.toFixed(4)},${p.longitude.toFixed(4)}`)
        .join("|")}`;
      const cached = await cacheGet(cacheKey);
      if (cached) return cached;

      const res = await fetch(`https://api.openrouteservice.org/v2/matrix/${profile}`, {
        method: "POST",
        headers: {
          Authorization: ORS_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          locations: points.map((p) => [p.longitude, p.latitude]),
          metrics: ["distance", "duration"],
          units: "km",
        }),
      });

      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.distances) && Array.isArray(json.durations)) {
          const payload = {
            distancesKm: json.distances.map((row) =>
              row.map((d) => (d === null ? 0 : Math.round(d * 100) / 100))
            ),
            durationsMin: json.durations.map((row) =>
              row.map((s) => (s === null ? 0 : Math.round(s / 60)))
            ),
            method: "openrouteservice",
            isApproximate: false,
          };
          await cacheSet(cacheKey, payload, 3600 * 6);
          return payload;
        }
      }
    } catch (err) {
      console.warn("[ORS_MATRIX_FALLBACK]", err.message);
    }
  }

  // Approximate Haversine matrix fallback
  const speed = FALLBACK_SPEED_KMH[mode] || 28;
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
      // Apply modest 1.25x road tortuosity factor for driving/cycling
      const factor = mode === "WALKING" ? 1.15 : 1.25;
      const dist = Math.round((straight ?? 0) * factor * 100) / 100;
      distancesKm[i][j] = dist;
      durationsMin[i][j] = Math.max(2, Math.round((dist / speed) * 60));
    }
  }

  return {
    distancesKm,
    durationsMin,
    method: "haversine-approximate",
    isApproximate: true,
  };
}

/**
 * Fetch GeoJSON LineString polyline connecting ordered stops.
 */
export async function fetchRoutePolyline(points, mode = "DRIVING") {
  const valid = points.filter(
    (p) => p.latitude !== null && p.latitude !== undefined && p.longitude !== null && p.longitude !== undefined
  );
  if (valid.length < 2) return null;

  const profile = ORS_PROFILES[mode] || "driving-car";

  if (ORS_KEY) {
    try {
      const res = await fetch(`https://api.openrouteservice.org/v2/directions/${profile}/geojson`, {
        method: "POST",
        headers: {
          Authorization: ORS_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          coordinates: valid.map((p) => [p.longitude, p.latitude]),
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const coords = json.features?.[0]?.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length > 0) {
          return {
            type: "LineString",
            coordinates: coords,
            method: "openrouteservice",
          };
        }
      }
    } catch {
      // Fallback below
    }
  }

  return {
    type: "LineString",
    coordinates: valid.map((p) => [p.longitude, p.latitude]),
    method: "straight-line-approximate",
  };
}

function routeTotals(order, distancesKm, durationsMin) {
  let dist = 0;
  let dur = 0;
  for (let i = 0; i < order.length - 1; i++) {
    dist += distancesKm[order[i]][order[i + 1]] || 0;
    dur += durationsMin[order[i]][order[i + 1]] || 0;
  }
  return {
    distanceKm: Math.round(dist * 100) / 100,
    durationMin: Math.round(dur),
  };
}

/**
 * Practical route optimization using Nearest Neighbor + 2-opt local improvement,
 * strictly preserving locked activities at their fixed slot indices.
 */
export async function optimizeDayActivities(activities, options = {}) {
  const mode = options.mode || "DRIVING";

  const routable = activities.filter(
    (a) =>
      a.latitude !== null &&
      a.latitude !== undefined &&
      a.longitude !== null &&
      a.longitude !== undefined
  );

  if (routable.length < 3) {
    const matrix = await fetchDistanceDurationMatrix(routable, mode);
    const originalOrder = routable.map((_, idx) => idx);
    const totals = routeTotals(originalOrder, matrix.distancesKm, matrix.durationsMin);
    return {
      changed: false,
      orderedActivities: activities,
      originalDistanceKm: totals.distanceKm,
      optimizedDistanceKm: totals.distanceKm,
      distanceSavedKm: 0,
      originalDurationMin: totals.durationMin,
      optimizedDurationMin: totals.durationMin,
      timeSavedMin: 0,
      method: matrix.method,
      isApproximate: matrix.isApproximate,
      disclaimer:
        "At least 3 geocoded stops are required to reorder a route. Distances are calculated via heuristic routing.",
    };
  }

  const matrix = await fetchDistanceDurationMatrix(routable, mode);
  const n = routable.length;
  const originalOrder = Array.from({ length: n }, (_, i) => i);
  const originalTotals = routeTotals(originalOrder, matrix.distancesKm, matrix.durationsMin);

  // Identify locked indices so they never move
  const lockedIndices = new Set(
    routable.map((a, idx) => (a.isLocked ? idx : -1)).filter((idx) => idx !== -1)
  );

  // Step 1: Nearest Neighbor construction over unlocked positions
  const unlockedIndices = originalOrder.filter((idx) => !lockedIndices.has(idx));
  const bestOrder = Array(n).fill(null);
  for (const l of lockedIndices) {
    bestOrder[l] = l;
  }

  if (unlockedIndices.length > 0) {
    const unused = new Set(unlockedIndices);
    // Find first slot to fill
    for (let pos = 0; pos < n; pos++) {
      if (bestOrder[pos] !== null) continue;

      // Reference previous stop if available
      const prevIdx = pos > 0 ? bestOrder[pos - 1] : null;
      let chosen = null;

      if (prevIdx !== null) {
        let minD = Infinity;
        for (const cand of unused) {
          const d = matrix.distancesKm[prevIdx][cand];
          if (d < minD) {
            minD = d;
            chosen = cand;
          }
        }
      } else {
        // Start from original first unlocked stop to anchor the morning cleanly
        chosen = unlockedIndices[0];
      }

      bestOrder[pos] = chosen;
      unused.delete(chosen);
    }

    // Step 2: 2-opt swap improvement (skipping locked slots)
    let improved = true;
    let iterations = 0;
    while (improved && iterations < 50) {
      improved = false;
      iterations += 1;
      const currentDist = routeTotals(bestOrder, matrix.distancesKm, matrix.durationsMin).distanceKm;

      for (let i = 0; i < n - 1; i++) {
        if (lockedIndices.has(i)) continue;
        for (let j = i + 1; j < n; j++) {
          if (lockedIndices.has(j)) continue;

          // Ensure no locked item lies inside [i..j] if reversing segment; otherwise swap i and j directly
          let hasLockedBetween = false;
          for (let k = i; k <= j; k++) {
            if (lockedIndices.has(k)) {
              hasLockedBetween = true;
              break;
            }
          }

          const candidate = [...bestOrder];
          if (hasLockedBetween) {
            [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
          } else {
            const reversed = candidate.slice(i, j + 1).reverse();
            candidate.splice(i, j - i + 1, ...reversed);
          }

          const candDist = routeTotals(candidate, matrix.distancesKm, matrix.durationsMin).distanceKm;
          if (candDist + 0.01 < currentDist) {
            bestOrder.splice(0, n, ...candidate);
            improved = true;
          }
        }
      }
    }
  }

  let optimizedTotals = routeTotals(bestOrder, matrix.distancesKm, matrix.durationsMin);
  let finalOrder = bestOrder;

  // Never worsen the route
  if (optimizedTotals.distanceKm >= originalTotals.distanceKm) {
    finalOrder = originalOrder;
    optimizedTotals = originalTotals;
  }

  // Map back into full activity array (preserving any non-geocoded items at the end)
  const reorderedRoutable = finalOrder.map((origIdx, stepIdx) => {
    const act = routable[origIdx];
    const prevOrigIdx = stepIdx > 0 ? finalOrder[stepIdx - 1] : null;
    return {
      ...act,
      distanceFromPrevKm:
        prevOrigIdx !== null ? matrix.distancesKm[prevOrigIdx][origIdx] : 0,
      travelTimeFromPrevMin:
        prevOrigIdx !== null ? matrix.durationsMin[prevOrigIdx][origIdx] : 0,
    };
  });

  const nonRoutable = activities.filter(
    (a) =>
      a.latitude === null ||
      a.latitude === undefined ||
      a.longitude === null ||
      a.longitude === undefined
  );

  const orderedActivities = [...reorderedRoutable, ...nonRoutable];
  const polyline = await fetchRoutePolyline(reorderedRoutable, mode);

  const distanceSavedKm =
    Math.round(Math.max(0, originalTotals.distanceKm - optimizedTotals.distanceKm) * 100) / 100;
  const timeSavedMin = Math.max(0, originalTotals.durationMin - optimizedTotals.durationMin);

  return {
    changed: distanceSavedKm > 0 || timeSavedMin > 0,
    orderedActivities,
    polyline,
    originalDistanceKm: originalTotals.distanceKm,
    optimizedDistanceKm: optimizedTotals.distanceKm,
    distanceSavedKm,
    originalDurationMin: originalTotals.durationMin,
    optimizedDurationMin: optimizedTotals.durationMin,
    timeSavedMin,
    method: matrix.method,
    isApproximate: matrix.isApproximate,
    disclaimer: matrix.isApproximate
      ? "Heuristic Nearest-Neighbor + 2-opt optimization using approximate Haversine road estimates (OpenRouteService key not configured)."
      : "Heuristic Nearest-Neighbor + 2-opt optimization using OpenRouteService distance/duration matrix.",
  };
}
