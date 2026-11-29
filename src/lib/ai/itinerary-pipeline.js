import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { AuthzError } from "../authorization";
import { geocodeLocation, fetchPlacesNear } from "../geoapify";
import { getWeatherForLocation } from "../weather";
import { optimizeDayActivities } from "../routing";
import { generateStructuredJson } from "./provider";
import { aiItinerarySchema, detectItineraryConflicts, resolveTimeSlot } from "./schemas";
import { roundMoney, sumMoney } from "../money";

function tripDayDate(startDate, dayNumber) {
  const date = new Date(startDate);
  date.setUTCDate(date.getUTCDate() + dayNumber - 1);
  return date.toISOString().split("T")[0];
}

function buildDeterministicFallback({ trip, places, weather, targetDayNumber }) {
  const totalTravellers = trip.adultsCount + trip.childrenCount;
  const totalBudget = Number(trip.totalBudget);
  const start = new Date(trip.startDate);
  const daysCount = trip.durationDays;

  const activitiesPerDay =
    trip.pace === "RELAXED" ? 3 : trip.pace === "PACKED" ? 5 : 4;

  const destinationShort = trip.destinationCity || trip.destinationName.split(",")[0];
  const dayBudgetCap = Math.round(totalBudget / Math.max(1, daysCount));
  const activityCostDefault = Math.max(150, Math.round((dayBudgetCap * 0.45) / activitiesPerDay));

  const dayNumbers = targetDayNumber
    ? [targetDayNumber]
    : Array.from({ length: daysCount }, (_, i) => i + 1);

  const slotTemplates = [
    { start: "09:00", end: "11:00", duration: 120, type: "SIGHTSEEING" },
    { start: "12:30", end: "14:00", duration: 90, type: "FOOD" },
    { start: "15:00", end: "17:00", duration: 120, type: "CULTURE" },
    { start: "18:00", end: "19:30", duration: 90, type: "RELAXATION" },
    { start: "20:00", end: "21:30", duration: 90, type: "FOOD" },
  ];

  const days = dayNumbers.map((dayNum) => {
    const dateStr = tripDayDate(start, dayNum);

    const dayActivities = [];
    for (let slotIdx = 0; slotIdx < activitiesPerDay; slotIdx++) {
      const tpl = slotTemplates[slotIdx];
      const placeIdx = ((dayNum - 1) * activitiesPerDay + slotIdx) % Math.max(1, places.length);
      const place = places[placeIdx];

      if (place) {
        dayActivities.push({
          title: place.name,
          description: `Explore ${place.name} in ${destinationShort}.`,
          activityType: tpl.type,
          placeId: place.placeId || null,
          location: place.address || `${place.name}, ${destinationShort}`,
          latitude: place.latitude ?? trip.destinationLat,
          longitude: place.longitude ?? trip.destinationLng,
          startTime: tpl.start,
          endTime: tpl.end,
          durationMinutes: tpl.duration,
          estimatedCost: activityCostDefault,
          costBasis: "Estimated budget-proportioned allowance (unverified)",
          transportationMode: trip.transportModes?.[0] || "PUBLIC_TRANSPORT",
          distanceFromPrevious: null,
          estimatedTravelTime: null,
          bookingUrl: place.website || null,
          sourceReferences: ["Geoapify Places"],
          verificationStatus: "VERIFIED",
          openingHours: place.openingHours || null,
        });
      } else {
        const interest = trip.interests?.[slotIdx % Math.max(1, trip.interests?.length || 1)] || "Local Exploration";
        dayActivities.push({
          title:
            tpl.type === "FOOD"
              ? `Local ${destinationShort} Dining Experience`
              : `${destinationShort} ${interest} Walk`,
          description: `Flexible ${interest.toLowerCase()} block tailored to your ${trip.pace.toLowerCase()} pace.`,
          activityType: tpl.type,
          placeId: null,
          location: trip.destinationName,
          latitude: trip.destinationLat,
          longitude: trip.destinationLng,
          startTime: tpl.start,
          endTime: tpl.end,
          durationMinutes: tpl.duration,
          estimatedCost: activityCostDefault,
          costBasis: "Estimated placeholder allowance",
          transportationMode: trip.transportModes?.[0] || "WALKING",
          distanceFromPrevious: null,
          estimatedTravelTime: null,
          bookingUrl: null,
          sourceReferences: [],
          verificationStatus: "ESTIMATED",
          openingHours: null,
        });
      }
    }

    const dayEst = dayActivities.reduce((s, a) => s + a.estimatedCost, 0);
    return {
      dayNumber: dayNum,
      date: dateStr,
      title: `Day ${dayNum}: Exploring ${destinationShort}`,
      description: `Balanced ${trip.pace.toLowerCase()} itinerary for ${destinationShort}.`,
      estimatedCost: dayEst,
      estimatedTravelTime: 35,
      activities: dayActivities,
    };
  });

  const estTotal = days.reduce((s, d) => s + d.estimatedCost, 0);
  const warnings = [
    "AI itinerary generation was unavailable — generated using grounded place & heuristic schedule planner.",
  ];
  if (!weather?.withinForecastWindow) {
    warnings.push("Trip dates fall outside the 5-day live weather forecast window.");
  }

  return {
    tripTitle: trip.title,
    tripSummary: `${daysCount}-day ${trip.pace.toLowerCase()} itinerary in ${trip.destinationName} for ${totalTravellers} traveller(s).`,
    destination: trip.destinationName,
    startDate: start.toISOString().split("T")[0],
    endDate: new Date(trip.endDate).toISOString().split("T")[0],
    currency: trip.currency,
    travellerCount: totalTravellers,
    totalBudget,
    estimatedTotalCost: estTotal,
    budgetBreakdown: {
      accommodation: Math.round(totalBudget * 0.32),
      transportation: Math.round(totalBudget * 0.22),
      food: Math.round(totalBudget * 0.2),
      activities: Math.round(estTotal),
      localTravel: Math.round(totalBudget * 0.06),
      miscellaneous: Math.round(totalBudget * 0.05),
    },
    days,
    recommendations: [
      `Prioritize early-morning starts around ${trip.preferredWakeTime || "08:00"} for popular sights.`,
    ],
    packingList: [
      { item: "Comfortable walking shoes", category: "Footwear" },
      { item: "Reusable water bottle", category: "Essentials" },
      { item: "Power bank & charging cables", category: "Electronics" },
    ],
    travelTips: [
      "Verify local opening hours and advance ticket rules directly with operators before departure.",
    ],
    warnings,
    assumptions: [
      "Activity costs and dining estimates are approximate averages and not confirmed operator quotes.",
    ],
  };
}

/**
 * Execute the full 15-step AI Itinerary Generation Pipeline for a trip (or a single day).
 */
export async function generateTripItinerary({ tripId, userId, targetDayNumber = null, proposalId = null }) {
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      days: {
        orderBy: { dayNumber: "asc" },
        include: { activities: { orderBy: { sortOrder: "asc" } } },
      },
    },
  });

  if (!trip) {
    throw new AuthzError("Trip not found.", 404);
  }

  if (targetDayNumber !== null && (
    !Number.isInteger(targetDayNumber) || targetDayNumber < 1 || targetDayNumber > trip.durationDays
  )) {
    throw new AuthzError("Choose a day within the trip dates.", 422);
  }

  // Step 3: Ensure verified geographical coordinates
  let destLat = trip.destinationLat;
  let destLng = trip.destinationLng;
  if (destLat === null || destLng === null) {
    const geo = await geocodeLocation(trip.destinationName);
    if (geo) {
      destLat = geo.latitude;
      destLng = geo.longitude;
    }
  }

  // Step 4: Retrieve verified attractions & restaurants from Geoapify
  const placesResult = await fetchPlacesNear({
    latitude: destLat,
    longitude: destLng,
    interests: trip.interests || [],
    limit: 24,
  });

  // Step 6: Fetch weather forecast when within supported window
  const weather = await getWeatherForLocation({
    latitude: destLat,
    longitude: destLng,
    startDate: trip.startDate,
    endDate: trip.endDate,
  });

  // Respect locked activities if regenerating
  const existingTargetDay = targetDayNumber
    ? trip.days.find((d) => d.dayNumber === targetDayNumber)
    : null;
  const lockedActivities = existingTargetDay
    ? existingTargetDay.activities.filter((a) => a.isLocked)
    : [];

  const totalTravellers = trip.adultsCount + trip.childrenCount;
  const startStr = new Date(trip.startDate).toISOString().split("T")[0];
  const endStr = new Date(trip.endDate).toISOString().split("T")[0];

  const systemPrompt = `You are TripCraft AI, an expert travel planning architect.
You MUST return ONLY valid JSON matching the exact schema requested.
CRITICAL RULES:
- Never fabricate verified ticket prices, hotel availability, or opening hours as guaranteed facts.
- Set verificationStatus to "VERIFIED" ONLY for places provided in the Geoapify Verified Places list below; otherwise set "ESTIMATED" or "UNAVAILABLE".
- Always leave realistic meal & rest buffers and respect the requested pace (${trip.pace}).
- Include realistic estimatedCost in ${trip.currency} with an explicit costBasis string.`;

  const userPrompt = JSON.stringify({
    task: targetDayNumber
      ? `Regenerate ONLY Day ${targetDayNumber} of the trip, keeping lockedActivities intact.`
      : `Generate a complete ${trip.durationDays}-day itinerary.`,
    trip: {
      title: trip.title,
      origin: trip.originName,
      destination: trip.destinationName,
      startDate: startStr,
      endDate: endStr,
      durationDays: trip.durationDays,
      travellerCount: totalTravellers,
      totalBudget: Number(trip.totalBudget),
      currency: trip.currency,
      travelStyle: trip.travelStyle,
      pace: trip.pace,
      interests: trip.interests,
      transportModes: trip.transportModes,
      accommodationPrefs: trip.accommodationPrefs,
      dietaryPrefs: trip.dietaryPrefs,
      mustVisit: trip.mustVisit,
      placesToAvoid: trip.placesToAvoid,
      accessibilityNeeds: trip.accessibilityNeeds,
      preferredWakeTime: trip.preferredWakeTime,
      additionalInstructions: trip.additionalInstructions,
    },
    lockedActivities: lockedActivities.map((a) => ({
      title: a.title,
      location: a.locationName,
      startTime: a.startTime,
      endTime: a.endTime,
    })),
    verifiedGeoapifyPlaces: placesResult.places.slice(0, 18),
    weatherForecast: weather.available ? weather.tripDaily || weather.daily : "Unavailable for dates",
    requiredJsonStructure: {
      tripTitle: "string",
      tripSummary: "string",
      destination: "string",
      startDate: "YYYY-MM-DD",
      endDate: "YYYY-MM-DD",
      currency: trip.currency,
      travellerCount: totalTravellers,
      totalBudget: Number(trip.totalBudget),
      estimatedTotalCost: "number",
      budgetBreakdown: {
        accommodation: "number",
        transportation: "number",
        food: "number",
        activities: "number",
        localTravel: "number",
        miscellaneous: "number",
      },
      days: [
        {
          dayNumber: 1,
          date: "YYYY-MM-DD",
          title: "string",
          description: "string",
          estimatedCost: "number",
          estimatedTravelTime: "number (minutes)",
          activities: [
            {
              title: "string",
              description: "string",
              activityType: "SIGHTSEEING | FOOD | CULTURE | ADVENTURE | NATURE | RELAXATION | SHOPPING",
              placeId: "string | null",
              location: "string",
              latitude: "number | null",
              longitude: "number | null",
              startTime: "HH:MM",
              endTime: "HH:MM",
              durationMinutes: "number",
              estimatedCost: "number",
              costBasis: "string",
              transportationMode: "string",
              distanceFromPrevious: "number | null",
              estimatedTravelTime: "number | null",
              bookingUrl: "string | null",
              sourceReferences: ["string"],
              verificationStatus: "VERIFIED | ESTIMATED | UNAVAILABLE",
              openingHours: "string | null",
            },
          ],
        },
      ],
      recommendations: ["string"],
      packingList: [{ item: "string", category: "string" }],
      travelTips: ["string"],
      warnings: ["string"],
      assumptions: ["string"],
    },
  });

  // Steps 8–10: Call AI provider & validate strictly with Zod
  const aiResult = await generateStructuredJson({
    systemPrompt,
    userPrompt,
    zodSchema: aiItinerarySchema,
    userId,
    tripId,
    operation: targetDayNumber ? "REGENERATE_DAY" : "GENERATE_ITINERARY",
  });


  const dayNumbers = targetDayNumber
    ? [targetDayNumber]
    : Array.from({ length: trip.durationDays }, (_, index) => index + 1);
  const aiDays = aiResult.ok ? new Set(aiResult.data.days.map((day) => day.dayNumber)) : new Set();
  const useAi = aiResult.ok && aiResult.data.days.length === dayNumbers.length &&
    dayNumbers.every((dayNumber) => aiDays.has(dayNumber));
  const validatedPlan = useAi
    ? aiResult.data
    : buildDeterministicFallback({ trip, places: placesResult.places, weather, targetDayNumber });
  const provider = useAi ? aiResult.provider : "deterministic-fallback";

  const existingDays = new Map(trip.days.map((day) => [day.dayNumber, day]));
  const preparedDays = [];
  for (const dayPlan of [...validatedPlan.days].sort((a, b) => a.dayNumber - b.dayNumber)) {
    const existing = existingDays.get(dayPlan.dayNumber);
    const locked = existing?.activities.filter((activity) => activity.isLocked) || [];
    const generated = dayPlan.activities.filter((activity) => !locked.some((saved) =>
      (activity.placeId && activity.placeId === saved.placeId) ||
      (activity.title.trim().toLowerCase() === saved.title.trim().toLowerCase() &&
        activity.startTime === saved.startTime)
    ));
    const optResult = await optimizeDayActivities(generated, { mode: "DRIVING" });
    const dateString = tripDayDate(trip.startDate, dayPlan.dayNumber);
    const matchedWeather = (weather?.daily || []).find((entry) => entry.date === dateString);
    const startOrder = Math.max(-1, ...locked.map((activity) => activity.sortOrder)) + 1;
    const activities = optResult.orderedActivities.map((act, idx) => ({
      tripId,
      title: act.title,
      description: act.description,
      activityType: act.activityType || "SIGHTSEEING",
      placeId: act.placeId,
      locationName: act.location,
      latitude: act.latitude,
      longitude: act.longitude,
      startTime: act.startTime,
      endTime: act.endTime,
      durationMinutes: act.durationMinutes || 60,
      estimatedCost: roundMoney(act.estimatedCost || 0),
      currency: trip.currency,
      costBasis: act.costBasis,
      transportationMode: act.transportationMode,
      distanceFromPrevKm: act.distanceFromPrevKm ?? act.distanceFromPrevious,
      travelTimeFromPrevMin: act.travelTimeFromPrevMin ?? act.estimatedTravelTime,
      openingHours: act.openingHours,
      bookingUrl: act.bookingUrl,
      sourceReferences: act.sourceReferences || [],
      verificationStatus: act.verificationStatus || "ESTIMATED",
      sortOrder: startOrder + idx,
      timeSlot: resolveTimeSlot(act.startTime),
    }));
    preparedDays.push({
      existingId: existing?.id,
      activities,
      dayNumber: dayPlan.dayNumber,
      data: {
        date: new Date(dateString),
        title: dayPlan.title,
        description: dayPlan.description,
        estimatedCost: roundMoney(sumMoney([...locked, ...activities].map((act) => Number(act.estimatedCost)))),
        estimatedTravelTimeMin: optResult.optimizedDurationMin,
        routeDistanceKm: optResult.optimizedDistanceKm,
        routeDurationMin: optResult.optimizedDurationMin,
        routePolyline: optResult.polyline || Prisma.DbNull,
        isOptimized: optResult.changed,
        weatherSnapshot: matchedWeather || undefined,
      },
    });
  }

  const savedDays = await prisma.$transaction(async (tx) => {
    const claim = await tx.trip.updateMany({
      where: { id: tripId, version: trip.version },
      data: { version: { increment: 1 }, destinationLat: destLat, destinationLng: destLng },
    });
    if (!claim.count) {
      throw new AuthzError("The trip changed while generating. Refresh and try again.", 409);
    }

    if (proposalId) {
      const proposal = await tx.chatMessage.updateMany({
        where: { id: proposalId, userId, tripId, actionStatus: "PENDING" },
        data: { actionStatus: "APPLIED" },
      });
      if (!proposal.count) throw new AuthzError("This proposal is no longer pending.", 409);
    }

    if (trip.days.length) {
      const lastVersion = await tx.itineraryVersion.findFirst({
        where: { tripId },
        orderBy: { versionNumber: "desc" },
        select: { versionNumber: true },
      });
      await tx.itineraryVersion.create({
        data: {
          tripId,
          versionNumber: (lastVersion?.versionNumber || 0) + 1,
          label: targetDayNumber
            ? "Before regenerating Day " + targetDayNumber
            : "Before full itinerary regeneration",
          snapshot: { summary: trip.summary, days: trip.days },
          createdById: userId,
        },
      });
    }

    const removedDayIds = targetDayNumber
      ? []
      : trip.days.filter((day) => day.dayNumber > trip.durationDays).map((day) => day.id);
    if (removedDayIds.length) {
      await tx.itineraryDay.deleteMany({ where: { tripId, id: { in: removedDayIds } } });
    }

    const existingDays = preparedDays.filter((day) => day.existingId);
    const dayIds = new Map(existingDays.map((day) => [day.dayNumber, day.existingId]));
    if (existingDays.length) {
      await tx.activity.deleteMany({ where: { tripId, dayId: { in: [...dayIds.values()] }, isLocked: false } });
      for (const { existingId, data } of existingDays) {
        await tx.itineraryDay.update({ where: { id: existingId }, data, select: { id: true } });
      }
    }

    const newDays = preparedDays.filter((day) => !day.existingId);
    if (newDays.length) {
      const created = await tx.itineraryDay.createManyAndReturn({
        data: newDays.map(({ dayNumber, data }) => ({ ...data, tripId, dayNumber })),
        select: { id: true, dayNumber: true },
      });
      for (const { id, dayNumber } of created) dayIds.set(dayNumber, id);
    }

    const activities = preparedDays.flatMap((day) =>
      day.activities.map((activity) => ({ ...activity, dayId: dayIds.get(day.dayNumber) }))
    );
    if (activities.length) await tx.activity.createMany({ data: activities });

    const totals = await tx.activity.aggregate({ where: { tripId }, _sum: { estimatedCost: true } });
    await tx.trip.update({
      where: { id: tripId },
      data: {
        estimatedTotalCost: totals._sum.estimatedCost ?? 0,
        ...(!targetDayNumber && {
          title: validatedPlan.tripTitle || trip.title,
          summary: validatedPlan.tripSummary || trip.summary,
          status: trip.status === "DRAFT" ? "PLANNING" : trip.status,
          packingList: validatedPlan.packingList || [],
          travelTips: validatedPlan.travelTips || [],
          warnings: validatedPlan.warnings || [],
          assumptions: validatedPlan.assumptions || [],
          aiMetadata: {
            provider,
            model: useAi ? aiResult.model : "grounded-heuristic",
            generatedAt: new Date().toISOString(),
            placesFound: placesResult.places.length,
          },
        }),
      },
      select: { id: true },
    });
    return tx.itineraryDay.findMany({
      where: { tripId, dayNumber: { in: dayNumbers } },
      orderBy: { dayNumber: "asc" },
      include: { activities: { orderBy: { sortOrder: "asc" } } },
    });
  }, { maxWait: 5_000, timeout: 30_000 });

  const conflicts = detectItineraryConflicts(savedDays, Number(trip.totalBudget));

  return {
    provider,
    days: savedDays,
    conflicts,
  };
}
