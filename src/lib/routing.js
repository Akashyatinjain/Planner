import { routesIntegrationService } from "@/server/integrations/maps/routes.service";

export async function fetchDistanceDurationMatrix(points, mode = "DRIVING", context) {
  return routesIntegrationService.computeMatrix(points, mode, context);
}

export async function fetchRoutePolyline(points, mode = "DRIVING") {
  return routesIntegrationService.computePolyline(points, mode);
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
  const { mode = "DRIVING", tripId, userId } = options;
  const context = { tripId, userId };

  const routable = activities.filter(
    (a) =>
      a.latitude !== null &&
      a.latitude !== undefined &&
      a.longitude !== null &&
      a.longitude !== undefined
  );

  if (routable.length < 3) {
    const matrix = await fetchDistanceDurationMatrix(routable, mode, context);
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
      verificationStatus: matrix.verificationStatus,
      isApproximate: matrix.isApproximate,
      disclaimer:
        "At least 3 geocoded stops are required to reorder a route. Distances are calculated via heuristic routing.",
    };
  }

  const matrix = await fetchDistanceDurationMatrix(routable, mode, context);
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
    verificationStatus: matrix.verificationStatus,
    isApproximate: matrix.isApproximate,
    disclaimer: matrix.isApproximate
      ? "Heuristic Nearest-Neighbor + 2-opt optimization using approximate Haversine road estimates (OpenRouteService key not configured)."
      : "Heuristic Nearest-Neighbor + 2-opt optimization using OpenRouteService distance/duration matrix.",
  };
}
