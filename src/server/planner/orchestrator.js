import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { MAX_ITINERARY_DAYS } from "@/lib/constants";
import { BadRequestError, ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { recordAuditLog } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";
import { roundMoney, sumMoney } from "@/lib/money";
import { resolveTimeSlot } from "@/lib/ai/schemas";
import { jobRepository, TERMINAL_JOB_STATUSES } from "@/server/repositories/job.repository";
import { itineraryRepository } from "@/server/repositories/itinerary.repository";
import { majorToMinor } from "@/server/repositories/base";
import { verifyAndFetchTravelData } from "./place-verifier";
import { selectAndClusterCandidates } from "./candidate-selector";
import { optimizeClusterRoute, recomputeDayRouteMetrics } from "./route-optimizer";
import { resolveDayLocalDate, scheduleDayTimeline } from "./time-scheduler";
import { validateAndRepairItinerary } from "./constraint-solver";
import { assignMultiCityDayPlans, buildDoorToDoorJourneyPlan } from "./journey-planner";
import { generatePersonalizedChecklist } from "./checklist-generator";
import { personalizeItineraryWithAi } from "@/server/integrations/ai/personalizer";
import { getRegionalTravelAdvisories } from "@/server/integrations/transport/transport.service";
import { haversineDistanceKm } from "@/lib/recommendations";

async function checkCancelled(jobId) {
  if (!jobId) return false;
  return jobRepository.isCancelled(jobId);
}

async function advanceStage(jobId, stage, extra) {
  if (!jobId) return true;
  const current = await jobRepository.updateStage(jobId, stage, extra);
  return current?.status === stage;
}

/**
 * Execute the full 9-Phase Hybrid Planning Pipeline for a trip (or a single target day).
 * Handles destination verification, place verification, spatial clustering, route matrix
 * optimization, IANA timeline scheduling, minor-unit budget calculation, controlled AI
 * personalization, hard constraint validation & bounded repair, and atomic transaction commit.
 */
export async function runItineraryGeneration({
  tripId,
  userId,
  jobId = null,
  targetDayNumber = null,
  proposalId = null,
  attempt = 1,
}) {
  const startedAt = Date.now();
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      days: {
        orderBy: { dayNumber: "asc" },
        include: { activities: { orderBy: { sortOrder: "asc" } } },
      },
      reservations: true,
      accommodations: true,
      transportSegments: true,
    },
  });

  if (!trip) {
    throw new NotFoundError("Trip not found.");
  }
  if (trip.durationDays > MAX_ITINERARY_DAYS) {
    throw new BadRequestError(`The planner supports up to ${MAX_ITINERARY_DAYS} days. Shorten the trip dates before generating.`);
  }
  if (targetDayNumber !== null &&
    (!Number.isInteger(targetDayNumber) || targetDayNumber < 1 || targetDayNumber > trip.durationDays)) {
    throw new BadRequestError("Choose a day within the trip dates.");
  }

  // Stage 1: FETCHING_DATA
  if (!(await advanceStage(jobId, "FETCHING_DATA", { attempts: attempt }))) return { cancelled: true };
  const fetched = await verifyAndFetchTravelData({ trip, userId });
  if (await checkCancelled(jobId)) return { cancelled: true };

  // Stage 2: VERIFYING_PLACES & Clustering (Phases C & D)
  if (!(await advanceStage(jobId, "VERIFYING_PLACES"))) return { cancelled: true };
  const enrichedTrip = {
    ...trip,
    destinationLat: fetched.destination.resolvedLat ?? trip.destinationLat,
    destinationLng: fetched.destination.resolvedLng ?? trip.destinationLng,
    destinationCountry: fetched.destination.resolvedCountry ?? trip.destinationCountry,
    destinationCity: fetched.destination.resolvedCity ?? trip.destinationCity,
    timezone: fetched.destination.timezone || trip.timezone,
  };

  const dayPlans = assignMultiCityDayPlans({
    trip: enrichedTrip,
    resolvedDestination: fetched.destination,
    additionalDestinations: trip.additionalDestinations || [],
    daysCount: trip.durationDays,
  });
  const journeyPlan = buildDoorToDoorJourneyPlan({
    trip: enrichedTrip,
    resolvedDestination: fetched.destination,
    transportData: fetched.transport,
    staysData: fetched.stays,
    reservations: trip.reservations || [],
    daysCount: trip.durationDays,
  });

  const SYSTEM_ANCHOR_TYPES = new Set([
    "ORIGIN_DEPARTURE",
    "OUTBOUND_TRANSIT",
    "RETURN_TRANSIT",
    "RETURN_ARRIVAL",
    "PERSONAL_BLOCK",
  ]);
  const isUserLockedStop = (a) => a.isLocked && !SYSTEM_ANCHOR_TYPES.has(a.anchorType);

  const maxPerDay = trip.pace === "RELAXED" ? 3 : trip.pace === "PACKED" ? 5 : 4;
  const unchangedDays = targetDayNumber ? trip.days.filter((day) => day.dayNumber !== targetDayNumber) : [];
  const excludedActivities = trip.days.flatMap((day) =>
    day.activities.filter((activity) => isUserLockedStop(activity) || (targetDayNumber && day.dayNumber !== targetDayNumber))
  );
  const lockedStopCounts = new Map(trip.days.map((day) => [
    day.dayNumber,
    day.activities.filter((activity) => isUserLockedStop(activity) && !["FOOD", "ACCOMMODATION", "TRANSPORTATION"].includes(activity.activityType)).length,
  ]));
  const clustered = selectAndClusterCandidates({
    candidates: fetched.candidates,
    trip: enrichedTrip,
    daysCount: trip.durationDays,
    maxPerDay,
    excludedActivities,
    targetDayNumber,
    lockedStopCounts,
    dayPlans,
  });
  if (await checkCancelled(jobId)) return { cancelled: true };

  const advisories = getRegionalTravelAdvisories({
    destination: trip.destinationName,
    startDate: trip.startDate,
  });

  // Stage 3: GENERATING (Phase H: Controlled AI Personalization referencing verified candidates)
  if (!(await advanceStage(jobId, "GENERATING"))) return { cancelled: true };
  const aiPersonalization = await personalizeItineraryWithAi({
    trip: enrichedTrip,
    dayBuckets: clustered.buckets,
    advisories,
    userId,
  });
  if (await checkCancelled(jobId)) return { cancelled: true };

  const aiDayMap = new Map(
    (aiPersonalization.ok ? aiPersonalization.data.days : []).map((d) => [d.dayNumber, d])
  );

  // Stage 4: OPTIMIZING_ROUTES & TIME SCHEDULING (Phases E & F)
  if (!(await advanceStage(jobId, "OPTIMIZING_ROUTES"))) return { cancelled: true };
  const existingDaysByNumber = new Map(trip.days.map((d) => [d.dayNumber, d]));
  const targetNumbers = targetDayNumber
    ? [targetDayNumber]
    : Array.from({ length: trip.durationDays }, (_, idx) => idx + 1);

  const builtDays = [];
  const routes = new Map();
  for (const dayNum of targetNumbers) {
    const existingDay = existingDaysByNumber.get(dayNum);
    const locked = (existingDay?.activities || []).filter(isUserLockedStop);
    const bucket = clustered.buckets.find((b) => b.dayNumber === dayNum);
    const dayPlan = dayPlans.find((p) => p.dayNumber === dayNum) || null;
    const aiDay = aiDayMap.get(dayNum);

    const tips = new Map((aiDay?.stopTips || []).map((tip) => [tip.candidateId, tip.tip]));
    const dayStops = (bucket?.places || []).map((stop) => ({
      ...stop,
      notes: stop.district ? null : tips.get(stop.candidateId) || null,
    }));
    const routeStops = [...locked, ...dayStops];
    const closeTogether = routeStops.every((a) => routeStops.every((b) =>
      (haversineDistanceKm(a.latitude, a.longitude, b.latitude, b.longitude) ?? Infinity) <= 1.4
    ));
    const hasLocalMode = (trip.transportModes || []).some((mode) =>
      ["CAR", "MOTORCYCLE", "RENTAL_SCOOTER", "PUBLIC_TRANSPORT", "METRO", "AUTO", "TAXI"].includes(mode)
    );
    const optRoute = await optimizeClusterRoute(routeStops, {
      transportModes: closeTogether && !hasLocalMode ? ["WALKING"] : trip.transportModes,
      preserveOrder: dayStops.some((stop) => stop.visitWindowStart != null || stop.openingHoursText),
      startAnchor: dayNum > 1 ? journeyPlan.baseStay : null,
      deferPolyline: true,
      userId,
      tripId,
    });
    routes.set(dayNum, optRoute);

    const localDate = resolveDayLocalDate(trip.localStartDate || trip.startDate, dayNum);
    const timeline = scheduleDayTimeline({
      dayNumber: dayNum,
      daysCount: trip.durationDays,
      localDate,
      timezone: enrichedTrip.timezone,
      stops: optRoute.orderedStops,
      trip: enrichedTrip,
      travelBetween: optRoute.travelBetween,
      mode: optRoute.mode,
      journeyPlan,
      cityName: dayPlan?.cityName || null,
    });

    const destShort = dayPlan?.cityName || enrichedTrip.destinationCity || trip.destinationName.split(",")[0];
    const matchedWeather = (fetched.weather?.daily || []).find((w) => w.date === localDate) || null;
    const dayWeatherRisk =
      matchedWeather?.weatherRisk || fetched.weather?.seasonalOutlook?.weatherRisk || null;

    builtDays.push({
      existingId: existingDay?.id || null,
      dayNumber: dayNum,
      date: new Date(`${localDate}T00:00:00Z`),
      localDate,
      timezone: enrichedTrip.timezone,
      dayType: timeline.dayType || "EXPLORE",
      weatherRisk: dayWeatherRisk,
      baseStayName: journeyPlan.baseStay?.name || null,
      baseStayAddress: journeyPlan.baseStay?.address || null,
      baseStayLat: journeyPlan.baseStay?.latitude ?? null,
      baseStayLng: journeyPlan.baseStay?.longitude ?? null,
      title: bucket?.title || aiDay?.title || `Exploring ${destShort}`,
      description:
        bucket?.description || aiDay?.description ||
        (dayStops.length ? `Plan your visits around ${dayStops.slice(0, 2).map((stop) => stop.name).join(" and ")}.` : null),
      activities: timeline.activities,
      skipped: timeline.skipped,
      isOptimized: optRoute.changed,
      weatherSnapshot: matchedWeather || (fetched.weather?.seasonalOutlook ? { seasonalOutlook: fetched.weather.seasonalOutlook } : null),
    });
  }

  if (await checkCancelled(jobId)) return { cancelled: true };

  // Stage 5: VALIDATING & REPAIR (Phases G & I)
  if (!(await advanceStage(jobId, "VALIDATING"))) return { cancelled: true };
  const solved = validateAndRepairItinerary({
    trip: enrichedTrip,
    days: builtDays,
    candidates: fetched.candidates,
    stays: fetched.stays,
    transport: fetched.transport,
    unchangedDays,
  });
  if (solved.validation.violations.length > 0) {
    throw new ValidationError(solved.validation.violations[0].message);
  }

  for (const day of solved.days) {
    const recomputed = await recomputeDayRouteMetrics(day.activities, {
      transportModes: trip.transportModes,
      userId,
      tripId,
    });
    day.activities = recomputed.activities;
    const route = await routes.get(day.dayNumber).summarizeTimeline(day.activities);
    day.segments = recomputed.segments.length ? recomputed.segments : route.segments;
    day.routeDistanceKm = recomputed.totalDistanceKm || route.totalDistanceKm;
    day.routeDurationMin = recomputed.totalDurationMin || route.totalDurationMin;
    day.polyline = route.polyline;
  }
  if (await checkCancelled(jobId)) return { cancelled: true };

  const combinedWarnings = Array.from(
    new Set([
      ...solved.validation.warnings,
      ...journeyPlan.timingWarnings,
      ...advisories.map((a) => a.message),
      ...(fetched.weather?.available === false && fetched.weather?.reason
        ? [fetched.weather.reason]
        : []),
      ...clustered.unmatchedMustVisits.map(
        (mv) => `Must-visit "${mv}" could not be matched automatically; add it manually if desired.`
      ),
      ...solved.alternatives,
      ...builtDays.flatMap((day) => day.skipped.map((reason) => `Day ${day.dayNumber}: ${reason}`)),
      ...builtDays.filter((day) => day.activities.filter((activity) => activity.candidateId || activity.isLocked).length < 2)
        .map((day) => `Day ${day.dayNumber}: Few matching stops fit your settings. Flexible time can be filled with locally confirmed visits.`),
    ])
  );

  const assumptions = Array.from(
    new Set([
      ...journeyPlan.assumptions,
      "Hotel rates and transport fares are planning estimates until verified on booking links.",
      ...(fetched.weather?.seasonalOutlook?.advisory
        ? [`Seasonal outlook (${fetched.weather.seasonalOutlook.condition}): ${fetched.weather.seasonalOutlook.advisory}`]
        : []),
      fetched.candidates.some((c) => c.verificationStatus === "VERIFIED")
        ? "Attraction coordinates and source metadata verified against external places registry."
        : "Curated place information and planning allowances are subject to local confirmation.",
    ])
  );

  const estimatedTotalMajor = solved.budgetSummary.estimatedTotalMinor / 100;
  const aiSummary = aiPersonalization.ok
    ? aiPersonalization.data.tripSummary
    : `${trip.durationDays}-day itinerary for ${trip.destinationName}, with door-to-door logistics, scheduled visits, meal breaks and group cost estimates.`;
  const travelTips = aiPersonalization.ok
    ? aiPersonalization.data.travelTips
    : ["Confirm local opening hours directly on venue pages prior to departure."];
  const generatedChecklist = generatePersonalizedChecklist({
    trip: enrichedTrip,
    weather: fetched.weather,
    reservations: trip.reservations || [],
    days: solved.days,
  });
  const packingList = generatedChecklist.map((c) => ({
    item: c.label,
    category: c.category,
    priority: c.priority,
  }));

  const savedResult = await prisma.$transaction(
    async (tx) => {
      if (jobId) {
        const jobClaim = await tx.generationJob.updateMany({
          where: { id: jobId, tripId, status: { notIn: TERMINAL_JOB_STATUSES } },
          data: { currentStage: "SAVING", progressPct: 95 },
        });
        if (jobClaim.count === 0) return { cancelled: true };
      }

      const claim = await tx.trip.updateMany({
        where: { id: tripId, version: trip.version },
        data: {
          version: { increment: 1 },
          destinationLat: enrichedTrip.destinationLat,
          destinationLng: enrichedTrip.destinationLng,
          destinationCountry: enrichedTrip.destinationCountry,
          destinationCity: enrichedTrip.destinationCity,
          timezone: enrichedTrip.timezone,
          summary: aiSummary,
          estimatedTotalCost: estimatedTotalMajor,
          estimatedTotalMinor: BigInt(solved.budgetSummary.estimatedTotalMinor),
          warnings: combinedWarnings,
          assumptions,
          travelTips,
          packingList,
          aiMetadata: {
            ...(trip.aiMetadata || {}),
            provider: aiPersonalization.ok ? aiPersonalization.provider : "deterministic-planner",
            model: aiPersonalization.ok ? aiPersonalization.model : null,
            validationMetrics: solved.validation.metrics,
            budgetDisclaimer: solved.budgetSummary.disclaimer,
            pricingInputs: {
              stays: {
                currency: fetched.stays?.currency || "INR",
                results: (fetched.stays?.results || []).map(({ tier, estimatedNightlyRate }) => ({ tier, estimatedNightlyRate })),
              },
              transport: {
                options: (fetched.transport?.options || []).filter((option) => option.mode !== "LOCAL_AUTO_CAB"),
                usesFallbackDistance: fetched.transport?.usesFallbackDistance ?? true,
              },
            },
            generatedAt: new Date().toISOString(),
          },
        },
      });

      if (claim.count === 0) {
        throw new ConflictError("Trip changed concurrently while saving itinerary.");
      }

      if (proposalId) {
        await tx.chatMessage
          .updateMany({
            where: { id: proposalId, userId, tripId, actionStatus: "PENDING" },
            data: { actionStatus: "APPLIED" },
          })
          .catch(() => {});
      }

      const itineraryRecord = await tx.itinerary.upsert({
        where: { tripId },
        update: {
          generationStatus: "ESTIMATED",
          summary: aiSummary,
          warnings: combinedWarnings,
          assumptions,
          qualityMetrics: solved.validation.metrics,
        },
        create: {
          tripId,
          generationStatus: "ESTIMATED",
          summary: aiSummary,
          warnings: combinedWarnings,
          assumptions,
          qualityMetrics: solved.validation.metrics,
        },
      });

      if (trip.days.length > 0) {
        await itineraryRepository.createVersionSnapshotTx(tx, {
          tripId,
          itineraryId: itineraryRecord.id,
          label: targetDayNumber
            ? `Before regenerating Day ${targetDayNumber}`
            : "Before 9-phase itinerary generation",
          createdById: userId,
        });
      }

      if (!targetDayNumber) {
        const obsoleteIds = trip.days
          .filter((d) => d.dayNumber > trip.durationDays)
          .map((d) => d.id);
        if (obsoleteIds.length > 0) {
          await tx.itineraryDay.deleteMany({ where: { tripId, id: { in: obsoleteIds } } });
        }
      }

      const dayRecords = [];
      for (const d of solved.days) {
        const dayEstimatedMajor = roundMoney(
          sumMoney(d.activities.map((a) => Number(a.estimatedCost || 0)))
        );

        let dayRow;
        if (d.existingId) {
          await tx.activity.deleteMany({
            where: {
              tripId,
              dayId: d.existingId,
              OR: [
                { isLocked: false },
                { anchorType: { in: Array.from(SYSTEM_ANCHOR_TYPES) } },
              ],
            },
          });
          await tx.routeSegment.deleteMany({
            where: { tripId, dayId: d.existingId },
          });
          dayRow = await tx.itineraryDay.update({
            where: { id: d.existingId },
            data: {
              itineraryId: itineraryRecord.id,
              date: d.date,
              localDate: d.localDate,
              timezone: d.timezone,
              dayType: d.dayType || "EXPLORE",
              weatherRisk: d.weatherRisk || null,
              baseStayName: d.baseStayName || null,
              baseStayAddress: d.baseStayAddress || null,
              baseStayLat: d.baseStayLat ?? null,
              baseStayLng: d.baseStayLng ?? null,
              title: d.title,
              description: d.description,
              estimatedCost: dayEstimatedMajor,
              estimatedCostMinor: BigInt(majorToMinor(dayEstimatedMajor)),
              estimatedTravelTimeMin: d.routeDurationMin,
              routeDistanceKm: d.routeDistanceKm,
              routeDurationMin: d.routeDurationMin,
              routePolyline: d.polyline || Prisma.DbNull,
              isOptimized: d.isOptimized,
              weatherSnapshot: d.weatherSnapshot || undefined,
            },
          });
        } else {
          dayRow = await tx.itineraryDay.create({
            data: {
              tripId,
              itineraryId: itineraryRecord.id,
              dayNumber: d.dayNumber,
              date: d.date,
              localDate: d.localDate,
              timezone: d.timezone,
              dayType: d.dayType || "EXPLORE",
              weatherRisk: d.weatherRisk || null,
              baseStayName: d.baseStayName || null,
              baseStayAddress: d.baseStayAddress || null,
              baseStayLat: d.baseStayLat ?? null,
              baseStayLng: d.baseStayLng ?? null,
              title: d.title,
              description: d.description,
              estimatedCost: dayEstimatedMajor,
              estimatedCostMinor: BigInt(majorToMinor(dayEstimatedMajor)),
              estimatedTravelTimeMin: d.routeDurationMin,
              routeDistanceKm: d.routeDistanceKm,
              routeDurationMin: d.routeDurationMin,
              routePolyline: d.polyline || Prisma.DbNull,
              isOptimized: d.isOptimized,
              weatherSnapshot: d.weatherSnapshot || undefined,
            },
          });
        }

        const createdActs = [];
        for (const act of d.activities.filter((activity) => isUserLockedStop(activity) && activity.id)) {
          await tx.activity.update({
            where: { id: act.id },
            data: {
              sortOrder: act.sortOrder,
              distanceFromPrevKm: act.distanceFromPrevKm ?? null,
              travelTimeFromPrevMin: act.travelTimeFromPrevMin ?? null,
            },
          });
          createdActs.push({ tempKey: act.id, id: act.id });
        }
        const unlockedToCreate = d.activities.filter((a) => !isUserLockedStop(a) || !a.id);
        for (const act of unlockedToCreate) {
          const created = await tx.activity.create({
            data: {
              dayId: dayRow.id,
              tripId,
              placeReferenceId: act.placeReferenceId || null,
              title: act.title,
              description: act.description,
              activityType: act.activityType || "SIGHTSEEING",
              anchorType: act.anchorType || null,
              priority: act.priority || null,
              queueTimeMin: act.queueTimeMin ?? 0,
              bookingRequired: Boolean(act.bookingRequired),
              alternatives: act.alternatives || undefined,
              travelCostMinor: act.travelCostMinor ?? 0,
              isIndoor: Boolean(act.isIndoor),
              placeId: act.placeId || null,
              locationName: act.locationName || trip.destinationName,
              address: act.address || act.locationName || trip.destinationName,
              latitude: act.latitude ?? null,
              longitude: act.longitude ?? null,
              localDate: act.localDate,
              startTime: act.startTime,
              endTime: act.endTime,
              startMinute: act.startMinute ?? null,
              endMinute: act.endMinute ?? null,
              durationMinutes: act.durationMinutes || 60,
              estimatedCost: roundMoney(act.estimatedCost || 0),
              estimatedCostMinor: BigInt(majorToMinor(act.estimatedCost || 0)),
              currency: trip.currency,
              costBasis: act.costBasis || null,
              transportationMode: act.transportationMode || null,
              distanceFromPrevKm: act.distanceFromPrevKm ?? null,
              travelTimeFromPrevMin: act.travelTimeFromPrevMin ?? null,
              openingHours: act.openingHours || null,
              isLocked: Boolean(act.isLocked),
              openingHoursStatus: act.openingHoursStatus || "UNVERIFIED",
              bookingUrl: act.bookingUrl || null,
              sourceReferences: act.sourceReferences || [],
              verificationStatus: act.verificationStatus || "UNVERIFIED",
              notes: act.notes || null,
              sortOrder: act.sortOrder ?? 0,
              timeSlot: resolveTimeSlot(act.startTime),
            },
          });
          createdActs.push({ tempKey: act.candidateId || act.id, id: created.id });
        }

        const actIdLookup = new Map(createdActs.map((x) => [x.tempKey, x.id]));
        if (Array.isArray(d.segments) && d.segments.length > 0) {
          await tx.routeSegment.createMany({
            data: d.segments.map((seg) => ({
              tripId,
              dayId: dayRow.id,
              fromActivityId: actIdLookup.get(seg.fromTempKey) || null,
              toActivityId: actIdLookup.get(seg.toTempKey) || null,
              sortOrder: seg.sortOrder,
              mode: seg.mode,
              distanceMeters: seg.distanceMeters,
              durationSeconds: seg.durationSeconds,
              bufferSeconds: seg.bufferSeconds,
              sourceProvider: seg.sourceProvider,
              verificationStatus: seg.verificationStatus,
              isApproximate: seg.isApproximate,
            })),
          });
        }

        dayRecords.push(dayRow);
      }

      // Persist stay, transport segment estimates & pre-trip checklist when full regeneration runs
      if (!targetDayNumber && solved.budgetSummary.nights > 0 && trip.includesAccommodation !== false && fetched.stays?.results?.length && tx.accommodation?.count) {
        const existingStayCount = await tx.accommodation.count({ where: { tripId } });
        if (existingStayCount === 0) {
          const chosenStay =
            fetched.stays.results.find((r) => r.tier === trip.travelStyle) ||
            fetched.stays.results[0];
          await tx.accommodation.create({
            data: {
              tripId,
              name: journeyPlan.baseStay?.name || chosenStay.name,
              address: journeyPlan.baseStay?.address || trip.destinationName,
              latitude: journeyPlan.baseStay?.latitude ?? enrichedTrip.destinationLat ?? null,
              longitude: journeyPlan.baseStay?.longitude ?? enrichedTrip.destinationLng ?? null,
              checkInTime: journeyPlan.baseStay?.checkInTime || "14:00",
              checkOutTime: journeyPlan.baseStay?.checkOutTime || "11:00",
              breakfastIncluded: Boolean(journeyPlan.baseStay?.breakfastIncluded),
              luggageStorage: true,
              checkInDate: trip.startDate,
              checkOutDate: trip.endDate,
              nights: chosenStay.nights,
              roomsRequired: chosenStay.roomsRequired,
              nightlyRateMinor: BigInt(majorToMinor(chosenStay.estimatedNightlyRate)),
              totalCostMinor: BigInt(majorToMinor(chosenStay.estimatedTotalCost)),
              currency: fetched.stays.currency || trip.currency,
              roomType: chosenStay.tier,
              sourceProvider: fetched.stays.sourceProvider,
              bookingUrl: chosenStay.bookingUrl,
              verificationStatus: "ESTIMATED",
              isConfirmed: false,
              notes: fetched.stays.disclaimer,
            },
          });
        }
      }

      if (!targetDayNumber && journeyPlan.transportSegmentSeeds?.length && tx.transportSegment?.deleteMany) {
        await tx.transportSegment.deleteMany({
          where: { tripId, isConfirmed: false },
        });
        await tx.transportSegment.createMany({
          data: journeyPlan.transportSegmentSeeds.map((seg) => ({
            tripId,
            ...seg,
          })),
        });
      }

      if (!targetDayNumber && generatedChecklist.length > 0 && tx.packingItem?.deleteMany) {
        await tx.packingItem.deleteMany({
          where: { tripId, isAutoGenerated: true, isPacked: false },
        });
        const existingPackedLabels = new Set(
          (await tx.packingItem.findMany({ where: { tripId }, select: { label: true } })).map((p) =>
            p.label.toLowerCase()
          )
        );
        const toCreate = generatedChecklist.filter((c) => !existingPackedLabels.has(c.label.toLowerCase()));
        if (toCreate.length > 0) {
          await tx.packingItem.createMany({
            data: toCreate.map((c) => ({
              tripId,
              createdById: userId || trip.ownerId,
              ...c,
            })),
          });
        }
      }

      await tx.budget.upsert({
        where: { tripId },
        update: {
          estimatedMinor: BigInt(solved.budgetSummary.estimatedTotalMinor),
          hasUnknownCosts: solved.budgetSummary.hasUnknownCosts,
          version: { increment: 1 },
        },
        create: {
          tripId,
          plannedMinor: BigInt(solved.budgetSummary.plannedBudgetMinor),
          estimatedMinor: BigInt(solved.budgetSummary.estimatedTotalMinor),
          hasUnknownCosts: solved.budgetSummary.hasUnknownCosts,
          currency: trip.currency,
        },
      });

      const metricsJson = {
        durationMs: Date.now() - startedAt,
        dayCount: dayRecords.length,
        validPlaceRate: solved.validation.metrics.validPlaceRate,
        hardViolations: solved.validation.metrics.hardViolationCount,
        estimatedTotalMinor: solved.budgetSummary.estimatedTotalMinor,
        aiUsed: aiPersonalization.ok,
      };
      if (jobId) {
        await tx.generationJob.update({
          where: { id: jobId },
          data: {
            status: "COMPLETED", currentStage: "COMPLETED", progressPct: 100,
            completedAt: new Date(), metricsJson,
          },
        });
      }
      return { itineraryRecord, metricsJson };
    },
    { maxWait: 5000, timeout: 30000 }
  );

  if (savedResult.cancelled) return { cancelled: true };
  const { metricsJson } = savedResult;

  await recordAuditLog({
    tripId,
    userId,
    action: targetDayNumber ? "ITINERARY_DAY_REGENERATED" : "ITINERARY_GENERATED",
    entityType: "TRIP",
    entityId: tripId,
    details: metricsJson,
  });

  await publishTripEvent(tripId, "itinerary.updated", {
    jobId,
    targetDayNumber,
    actorId: userId,
  }).catch(() => {});

  if (prisma.notification?.create && trip.ownerId) {
    await prisma.notification
      .create({
        data: {
          userId: trip.ownerId,
          tripId,
          type: "ITINERARY_GENERATED",
          title: `Itinerary ready for ${trip.destinationName.split(",")[0]}`,
          message: targetDayNumber
            ? `Day ${targetDayNumber} schedule updated.`
            : `${trip.durationDays}-day door-to-door plan generated with checklist and cost summary.`,
          actionUrl: `/trips/${tripId}/itinerary`,
        },
      })
      .catch(() => {});
  }

  return {
    tripId,
    metrics: metricsJson,
    budgetSummary: solved.budgetSummary,
    validation: solved.validation,
    warnings: combinedWarnings,
  };
}
