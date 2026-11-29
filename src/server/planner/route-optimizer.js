import { routesIntegrationService } from "@/server/integrations/maps/routes.service";

const BUFFER_BY_MODE_MIN = {
  WALKING: 3,
  CYCLING: 5,
  DRIVING: 10,
  TRANSIT: 15,
};

function resolveEffectiveMode(tripModes = []) {
  if (!Array.isArray(tripModes) || tripModes.length === 0) return "DRIVING";
  const upper = tripModes.map((m) => String(m).toUpperCase());
  if (upper.includes("WALKING") && upper.length === 1) return "WALKING";
  if (upper.includes("PUBLIC_TRANSPORT")) return "TRANSIT";
  if (upper.includes("CYCLING") || upper.includes("RENTAL_SCOOTER")) return "CYCLING";
  if (upper.includes("CAR") || upper.includes("MOTORCYCLE")) return "DRIVING";
  return "DRIVING";
}

function totalsFromOrder(order, distancesKm, durationsMin, bufferMin) {
  let distanceKm = 0;
  let durationMin = 0;
  for (let i = 0; i < order.length - 1; i++) {
    const from = order[i];
    const to = order[i + 1];
    distanceKm += distancesKm[from]?.[to] || 0;
    durationMin += (durationsMin[from]?.[to] || 0) + bufferMin;
  }
  return {
    distanceKm: Math.round(distanceKm * 100) / 100,
    durationMin: Math.round(durationMin),
  };
}

/**
 * Phase E: Heuristic Nearest-Neighbor + 2-Opt Route Optimizer honoring locked anchors,
 * preferred transport mode, and traffic/transfer buffers.
 */
export async function optimizeClusterRoute(stops, { transportModes = [], userId = null, tripId = null } = {}) {
  const mode = resolveEffectiveMode(transportModes);
  const bufferMin = BUFFER_BY_MODE_MIN[mode] ?? 10;

  const routable = stops.filter((s) => s.latitude != null && s.longitude != null);
  const nonRoutable = stops.filter((s) => s.latitude == null || s.longitude == null);

  if (routable.length < 2) {
    return {
      mode,
      bufferMin,
      changed: false,
      orderedStops: stops,
      segments: [],
      polyline: null,
      totalDistanceKm: 0,
      totalDurationMin: 0,
      method: "single-stop",
      verificationStatus: "VERIFIED",
      isApproximate: false,
    };
  }

  const matrix = await routesIntegrationService.computeMatrix(routable, mode, { userId, tripId });
  const n = routable.length;
  const originalOrder = Array.from({ length: n }, (_, i) => i);
  const originalTotals = totalsFromOrder(
    originalOrder,
    matrix.distancesKm,
    matrix.durationsMin,
    bufferMin
  );

  const lockedPositions = new Set(
    routable.map((s, idx) => (s.isLocked ? idx : -1)).filter((idx) => idx !== -1)
  );
  const bestOrder = Array(n).fill(null);
  for (const l of lockedPositions) bestOrder[l] = l;

  const unlocked = originalOrder.filter((idx) => !lockedPositions.has(idx));
  if (unlocked.length > 0) {
    const remaining = new Set(unlocked);
    for (let pos = 0; pos < n; pos++) {
      if (bestOrder[pos] !== null) continue;
      const prevIdx = pos > 0 ? bestOrder[pos - 1] : null;
      let chosen = null;
      if (prevIdx !== null) {
        let bestDist = Infinity;
        for (const cand of remaining) {
          const d = matrix.distancesKm[prevIdx][cand];
          if (d < bestDist) {
            bestDist = d;
            chosen = cand;
          }
        }
      } else {
        chosen = unlocked[0];
      }
      bestOrder[pos] = chosen;
      remaining.delete(chosen);
    }

    // 2-opt local refinement skipping locked indices
    let improved = true;
    let guard = 0;
    while (improved && guard < 40) {
      improved = false;
      guard += 1;
      const currDist = totalsFromOrder(
        bestOrder,
        matrix.distancesKm,
        matrix.durationsMin,
        bufferMin
      ).distanceKm;

      for (let i = 0; i < n - 1; i++) {
        if (lockedPositions.has(i)) continue;
        for (let j = i + 1; j < n; j++) {
          if (lockedPositions.has(j)) continue;

          const hasLockedBetween = Array.from({ length: j - i + 1 }, (_, k) => i + k).some((pos) =>
            lockedPositions.has(pos)
          );

          const candOrder = [...bestOrder];
          if (hasLockedBetween) {
            [candOrder[i], candOrder[j]] = [candOrder[j], candOrder[i]];
          } else {
            const rev = candOrder.slice(i, j + 1).reverse();
            candOrder.splice(i, j - i + 1, ...rev);
          }

          const candDist = totalsFromOrder(
            candOrder,
            matrix.distancesKm,
            matrix.durationsMin,
            bufferMin
          ).distanceKm;
          if (candDist + 0.01 < currDist) {
            bestOrder.splice(0, n, ...candOrder);
            improved = true;
          }
        }
      }
    }
  }

  let optTotals = totalsFromOrder(bestOrder, matrix.distancesKm, matrix.durationsMin, bufferMin);
  let finalOrder = bestOrder;
  if (optTotals.distanceKm > originalTotals.distanceKm) {
    finalOrder = originalOrder;
    optTotals = originalTotals;
  }

  const orderedRoutable = finalOrder.map((origIdx, stepIdx) => {
    const prevOrigIdx = stepIdx > 0 ? finalOrder[stepIdx - 1] : null;
    const distanceFromPrevKm =
      prevOrigIdx !== null ? matrix.distancesKm[prevOrigIdx][origIdx] : 0;
    const rawMin = prevOrigIdx !== null ? matrix.durationsMin[prevOrigIdx][origIdx] : 0;
    const travelTimeFromPrevMin = prevOrigIdx !== null ? rawMin + bufferMin : 0;
    return {
      ...routable[origIdx],
      transportationMode: mode,
      distanceFromPrevKm,
      travelTimeFromPrevMin,
    };
  });

  const segments = [];
  for (let i = 0; i < orderedRoutable.length - 1; i++) {
    const a = orderedRoutable[i];
    const b = orderedRoutable[i + 1];
    segments.push({
      sortOrder: i,
      fromTempKey: a.candidateId || a.id,
      toTempKey: b.candidateId || b.id,
      mode,
      distanceMeters: Math.round((b.distanceFromPrevKm || 0) * 1000),
      durationSeconds: Math.max(0, ((b.travelTimeFromPrevMin || 0) - bufferMin) * 60),
      bufferSeconds: bufferMin * 60,
      sourceProvider: matrix.method,
      verificationStatus: matrix.verificationStatus,
      isApproximate: matrix.isApproximate,
    });
  }

  const polyline = await routesIntegrationService.computePolyline(orderedRoutable, mode);
  const changed = finalOrder.some((v, idx) => v !== idx);

  return {
    mode,
    bufferMin,
    changed,
    orderedStops: [...orderedRoutable, ...nonRoutable],
    segments,
    polyline,
    originalDistanceKm: originalTotals.distanceKm,
    totalDistanceKm: optTotals.distanceKm,
    totalDurationMin: optTotals.durationMin,
    method: matrix.method,
    verificationStatus: matrix.verificationStatus,
    isApproximate: matrix.isApproximate,
    disclaimer: matrix.isApproximate
      ? "Heuristic route using approximate Haversine road estimates."
      : "Heuristic Nearest-Neighbor + 2-opt route using live road matrix.",
  };
}
