import { isJourneyBlock } from "@/lib/trip-timing";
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
  if (upper.includes("PUBLIC_TRANSPORT") || upper.includes("TRANSIT")) return "TRANSIT";
  if (upper.includes("CYCLING") || upper.includes("RENTAL_SCOOTER")) return "CYCLING";
  if (upper.includes("CAR") || upper.includes("MOTORCYCLE")) return "DRIVING";
  return "DRIVING";
}

export function isTimelineStop(activity) {
  return !isJourneyBlock(activity) && Boolean(
    activity.candidateId || activity.placeReferenceId || activity.placeId || activity.isLocked ||
    (activity.latitude != null && activity.longitude != null)
  );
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
export async function optimizeClusterRoute(stops, {
  transportModes = [], userId = null, tripId = null, preserveOrder = false, deferPolyline = false, startAnchor = null,
} = {}) {
  const mode = resolveEffectiveMode(transportModes);
  const bufferMin = BUFFER_BY_MODE_MIN[mode] ?? 10;

  const routable = stops.filter((s) => s.latitude != null && s.longitude != null);
  const nonRoutable = stops.filter((s) => s.latitude == null || s.longitude == null);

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
  const bestOrder = preserveOrder ? [...originalOrder] : Array(n).fill(null);
  for (const l of lockedPositions) bestOrder[l] = l;

  const unlocked = originalOrder.filter((idx) => !lockedPositions.has(idx));
  if (!preserveOrder && unlocked.length > 0) {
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
        if (startAnchor?.latitude != null && startAnchor?.longitude != null) {
          let bestDist = Infinity;
          for (const cand of remaining) {
            const dLat = (routable[cand].latitude - startAnchor.latitude);
            const dLng = (routable[cand].longitude - startAnchor.longitude);
            const distApprox = dLat * dLat + dLng * dLng;
            if (distApprox < bestDist) {
              bestDist = distApprox;
              chosen = cand;
            }
          }
        }
        if (chosen === null) chosen = unlocked[0];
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

  const keyOf = (stop) => stop?.candidateId || stop?.id;
  const indexByKey = new Map(routable.map((stop, index) => [keyOf(stop), index]).filter(([key]) => key));
  function travelBetween(from, to) {
    const fromIndex = indexByKey.get(keyOf(from));
    const toIndex = indexByKey.get(keyOf(to));
    if (!from || !to || from === to) return { distanceFromPrevKm: 0, travelTimeFromPrevMin: 0 };
    if (fromIndex == null || toIndex == null) {
      return { distanceFromPrevKm: null, travelTimeFromPrevMin: bufferMin + 15 };
    }
    const distance = matrix.distancesKm[fromIndex][toIndex];
    const duration = matrix.durationsMin[fromIndex][toIndex];
    const samePoint = from.latitude === to.latitude && from.longitude === to.longitude;
    return { distanceFromPrevKm: distance, travelTimeFromPrevMin: samePoint ? 0 : duration + bufferMin };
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

  const polyline = deferPolyline ? null : await routesIntegrationService.computePolyline(orderedRoutable, mode);
  const changed = finalOrder.some((v, idx) => v !== idx);

  function refreshTimeline(activities) {
    let previous = null;
    for (const [sortOrder, activity] of activities.entries()) {
      activity.sortOrder = sortOrder;
      if (!isTimelineStop(activity)) continue;
      Object.assign(activity, travelBetween(previous, activity));
      activity.transportationMode = previous ? mode : activity.transportationMode;
      previous = activity;
    }
  }

  async function summarizeTimeline(activities) {
    const physicalStops = activities.filter(isTimelineStop);
    const segments = [];
    let totalDistanceKm = 0;
    let totalDurationMin = 0;
    for (let i = 1; i < physicalStops.length; i++) {
      const from = physicalStops[i - 1];
      const to = physicalStops[i];
      const distance = to.distanceFromPrevKm;
      const minutes = to.travelTimeFromPrevMin || 0;
      const approximate = matrix.isApproximate || distance == null;
      totalDistanceKm += distance || 0;
      totalDurationMin += minutes;
      if (distance == null) continue;
      const buffer = Math.min(bufferMin, minutes);
      segments.push({
        sortOrder: segments.length,
        fromTempKey: keyOf(from),
        toTempKey: keyOf(to),
        mode,
        distanceMeters: Math.round(distance * 1000),
        durationSeconds: (minutes - buffer) * 60,
        bufferSeconds: buffer * 60,
        sourceProvider: matrix.method,
        verificationStatus: approximate ? "ESTIMATED" : matrix.verificationStatus,
        isApproximate: approximate,
      });
    }
    const hasMissingCoordinates = physicalStops.some((act) => act.latitude == null || act.longitude == null);
    return {
      segments,
      totalDistanceKm: Math.round(totalDistanceKm * 100) / 100,
      totalDurationMin,
      polyline: hasMissingCoordinates ? null : await routesIntegrationService.computePolyline(physicalStops, mode),
    };
  }

  return {
    mode,
    bufferMin,
    changed,
    orderedStops: preserveOrder ? stops : [...orderedRoutable, ...nonRoutable],
    travelBetween,
    summarizeTimeline,
    refreshTimeline,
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

/**
 * Recompute inter-stop distances, travel minutes, and RouteSegment rows
 * AFTER any validation repair, removal, or assistant edit so metrics never go stale.
 */
export async function recomputeDayRouteMetrics(
  activities = [],
  { transportModes = [], userId = null, tripId = null } = {}
) {
  const mode = resolveEffectiveMode(transportModes);
  const bufferMin = BUFFER_BY_MODE_MIN[mode] ?? 10;
  const physicalStops = activities.filter(
    (act) =>
      act.latitude != null &&
      act.longitude != null &&
      (act.candidateId != null ||
        !["FOOD", "RELAXATION", "ACCOMMODATION", "TRANSPORTATION"].includes(act.activityType))
  );
  if (physicalStops.length === 0) {
    return { activities, segments: [], totalDistanceKm: 0, totalDurationMin: 0 };
  }

  const matrix = await routesIntegrationService.computeMatrix(physicalStops, mode, { userId, tripId });
  const keyOf = (s) => s.id || s.candidateId || `${s.sortOrder}:${s.title}`;
  const indexByKey = new Map(physicalStops.map((s, idx) => [keyOf(s), idx]));

  const updated = [];
  const segments = [];
  let totalDistanceKm = 0;
  let totalDurationMin = 0;
  let lastPhysicalIdx = null;
  let lastPhysicalStop = null;

  for (const act of activities) {
    const curIdx = indexByKey.get(keyOf(act));
    if (curIdx == null) {
      updated.push({
        ...act,
        distanceFromPrevKm: null,
        travelTimeFromPrevMin: null,
      });
      continue;
    }

    let distKm = 0;
    let travelMin = 0;
    if (lastPhysicalIdx !== null) {
      distKm = Number(matrix.distancesKm[lastPhysicalIdx]?.[curIdx] || 0);
      const rawMin = Number(matrix.durationsMin[lastPhysicalIdx]?.[curIdx] || 0);
      const samePt =
        lastPhysicalStop.latitude === act.latitude && lastPhysicalStop.longitude === act.longitude;
      travelMin = samePt ? 0 : rawMin + bufferMin;
      totalDistanceKm += distKm;
      totalDurationMin += travelMin;
      segments.push({
        sortOrder: segments.length,
        fromTempKey: lastPhysicalStop.candidateId || lastPhysicalStop.id,
        toTempKey: act.candidateId || act.id,
        mode: act.transportationMode || mode,
        distanceMeters: Math.round(distKm * 1000),
        durationSeconds: Math.max(0, (travelMin - bufferMin) * 60),
        bufferSeconds: bufferMin * 60,
        sourceProvider: matrix.method,
        verificationStatus: matrix.isApproximate ? "ESTIMATED" : matrix.verificationStatus,
        isApproximate: matrix.isApproximate,
      });
    }

    updated.push({
      ...act,
      distanceFromPrevKm: lastPhysicalIdx !== null ? Math.round(distKm * 100) / 100 : 0,
      travelTimeFromPrevMin: lastPhysicalIdx !== null ? travelMin : 0,
    });
    lastPhysicalIdx = curIdx;
    lastPhysicalStop = act;
  }

  return {
    activities: updated,
    segments,
    totalDistanceKm: Math.round(totalDistanceKm * 100) / 100,
    totalDurationMin: Math.round(totalDurationMin),
  };
}
