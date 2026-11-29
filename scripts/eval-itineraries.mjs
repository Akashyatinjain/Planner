import { register } from "node:module";
import fs from "node:fs";
import path from "node:path";

register(new URL("../workers/alias-loader.mjs", import.meta.url));

const { selectAndClusterCandidates } = await import("@/server/planner/candidate-selector");
const { optimizeClusterRoute } = await import("@/server/planner/route-optimizer");
const { resolveDayLocalDate, scheduleDayTimeline } = await import("@/server/planner/time-scheduler");
const { calculateDeterministicTripBudget } = await import("@/server/planner/budget-calculator");
const { validateAndRepairItinerary } = await import("@/server/planner/constraint-solver");
const { resolveFixturesForCity } = await import("../tests/fixtures/travel-fixtures.js");

const benchmarkPath = path.resolve(import.meta.dirname, "../tests/eval/benchmark-trips.json");
const benchmarks = JSON.parse(fs.readFileSync(benchmarkPath, "utf8"));

let failed = 0;
let totalPlaceRefs = 0;
let totalGroundedPlaces = 0;
let totalDistanceKm = 0;
const startedAt = Date.now();

for (const scenario of benchmarks) {
  const caseStart = Date.now();
  const candidates = resolveFixturesForCity(scenario.city);
  const trip = {
    ...scenario,
    id: `eval-${scenario.id}`,
    includesAccommodation: true,
    includesTransport: false,
    isRoundTrip: true,
    totalBudgetMinor: Math.round(scenario.totalBudget * 100),
    preferredWakeTime: scenario.pace === "RELAXED" ? "09:00" : "08:00",
  };

  const maxPerDay = trip.pace === "RELAXED" ? 3 : trip.pace === "PACKED" ? 5 : 4;
  const clustered = selectAndClusterCandidates({
    candidates,
    trip,
    daysCount: trip.durationDays,
    maxPerDay,
  });

  const scheduledDays = [];
  for (let i = 0; i < trip.durationDays; i++) {
    const dayNum = i + 1;
    const bucket = (clustered.buckets || []).find((b) => b.dayNumber === dayNum);
    const stops = bucket?.places || [];
    const localDate = resolveDayLocalDate(trip.localStartDate, dayNum);
    const opt = await optimizeClusterRoute(stops, {
      transportModes: trip.transportModes,
    });
    const timeline = scheduleDayTimeline({
      dayNumber: dayNum,
      daysCount: trip.durationDays,
      localDate,
      stops: opt.orderedStops,
      trip,
    });
    timeline.routeDistanceKm = opt.totalDistanceKm;
    timeline.routeDurationMin = opt.totalDurationMin;
    totalDistanceKm += opt.totalDistanceKm || 0;
    scheduledDays.push(timeline);
  }

  const budget = calculateDeterministicTripBudget({ trip, days: scheduledDays });
  const solved = validateAndRepairItinerary({
    trip,
    days: scheduledDays,
    candidates,
    budgetSummary: budget,
  });

  const scheduledActs = solved.days.flatMap((d) => d.activities);
  const candidateIds = new Set(candidates.map((c) => c.candidateId));
  const poiActs = scheduledActs.filter((a) => a.candidateId || a.placeReferenceId);
  const groundedCount = poiActs.filter(
    (a) => a.candidateId && candidateIds.has(a.candidateId)
  ).length;
  totalPlaceRefs += poiActs.length;
  totalGroundedPlaces += groundedCount;

  const avoidViolated = scheduledActs.some((a) =>
    (trip.placesToAvoid || []).some((bad) =>
      String(a.title).toLowerCase().includes(String(bad).toLowerCase())
    )
  );

  const b = budget.breakdownMinor;
  const transportRollupExact =
    b.outboundTransport + b.localTransport + b.returnTransport === b.transportation;
  const componentSumMinor =
    b.accommodation +
    b.transportation +
    b.food +
    b.activities +
    b.taxesAndFees +
    b.emergency;
  const budgetExact = transportRollupExact && componentSumMinor === budget.estimatedTotalMinor;

  const ok =
    solved.validation.valid &&
    groundedCount === poiActs.length &&
    poiActs.length > 0 &&
    !avoidViolated &&
    budgetExact;

  const elapsedMs = Date.now() - caseStart;
  console.log(
    `[${ok ? "PASS" : "FAIL"}] ${scenario.id.padEnd(30)} | days=${trip.durationDays} | stops=${poiActs.length} (grounded=${groundedCount}/${poiActs.length}) | valid=${solved.validation.valid} | budgetExact=${budgetExact} | ${elapsedMs}ms`
  );

  if (!ok) {
    failed += 1;
    console.error("  Violations:", solved.validation.violations);
  }
}

const totalMs = Date.now() - startedAt;
console.log("\n=== TripCraft AI Planner Evaluation Summary ===");
console.log(`Scenarios passed: ${benchmarks.length - failed}/${benchmarks.length}`);
console.log(
  `Place grounding rate: ${totalGroundedPlaces}/${totalPlaceRefs} (${totalPlaceRefs ? Math.round((totalGroundedPlaces / totalPlaceRefs) * 100) : 100}%)`
);
console.log(`Aggregate planned distance: ${Math.round(totalDistanceKm * 10) / 10} km`);
console.log(`Total evaluation duration: ${totalMs} ms`);

if (failed > 0) {
  process.exit(1);
}
