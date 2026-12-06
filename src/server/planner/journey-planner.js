import { haversineDistanceKm } from "@/lib/recommendations";
import { convertInrToTripMinor } from "./budget-calculator";
import { formatMinutesToTime, parseTimeToMinutes } from "./time-scheduler";

const INTERCITY_MODE_PRIORITY = [
  "FLIGHT",
  "TRAIN",
  "BUS",
  "CAR",
  "MOTORCYCLE",
  "RENTAL_SCOOTER",
  "SHARED_TRANSPORT",
  "PUBLIC_TRANSPORT",
];

function toIsoDateStr(val) {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10);
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

function diffCalendarDays(fromDate, toDate) {
  const fromStr = toIsoDateStr(fromDate);
  const toStr = toIsoDateStr(toDate);
  if (!fromStr || !toStr) return 0;
  const a = new Date(`${fromStr}T00:00:00Z`);
  const b = new Date(`${toStr}T00:00:00Z`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

function originTypeLabel(type) {
  switch (String(type || "HOME").toUpperCase()) {
    case "COLLEGE":
      return "College / Campus";
    case "OFFICE":
      return "Office";
    case "STATION":
      return "Railway / Bus Station";
    case "AIRPORT":
      return "Airport";
    default:
      return "Home / Starting Point";
  }
}

export function pickPrimaryIntercityMode(transportModes = [], estimatedDistanceKm = 350) {
  const upper = (Array.isArray(transportModes) ? transportModes : []).map((m) =>
    String(m).toUpperCase()
  );
  for (const mode of INTERCITY_MODE_PRIORITY) {
    if (upper.includes(mode)) return mode;
  }
  if (estimatedDistanceKm >= 900) return "FLIGHT";
  if (estimatedDistanceKm >= 160) return "TRAIN";
  return "BUS";
}

function fallbackDurationMinutes(mode, km) {
  const safeKm = Math.max(20, Number(km) || 320);
  if (mode === "FLIGHT") return Math.round(90 + (safeKm / 720) * 60);
  if (mode === "TRAIN") return Math.round(60 + (safeKm / 62) * 60);
  if (mode === "BUS") return Math.round(60 + (safeKm / 46) * 60);
  if (mode === "CAR" || mode === "MOTORCYCLE" || mode === "TAXI") {
    return Math.round(30 + (safeKm / 55) * 60);
  }
  return Math.round(45 + (safeKm / 45) * 60);
}

function buildDirectionsUrl(from, to, mode = "transit") {
  const travelmode =
    mode === "CAR" || mode === "MOTORCYCLE" || mode === "TAXI"
      ? "driving"
      : mode === "WALKING"
        ? "walking"
        : "transit";
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from || "")}&destination=${encodeURIComponent(to || "")}&travelmode=${travelmode}`;
}

/**
 * Distribute days across primary destination and structured multi-city additional stops.
 */
export function assignMultiCityDayPlans({
  trip,
  resolvedDestination,
  additionalDestinations = [],
  daysCount,
}) {
  const primaryStop = {
    name: trip.destinationCity || String(trip.destinationName || "").split(",")[0].trim(),
    fullName: trip.destinationName,
    latitude: resolvedDestination?.resolvedLat ?? trip.destinationLat ?? null,
    longitude: resolvedDestination?.resolvedLng ?? trip.destinationLng ?? null,
    nights: 1,
    isPrimary: true,
  };

  const extraStops = (Array.isArray(additionalDestinations) ? additionalDestinations : [])
    .map((stop) => {
      if (typeof stop === "string") {
        return { name: stop.split(",")[0].trim(), fullName: stop, nights: 1 };
      }
      if (!stop?.name) return null;
      return {
        name: stop.city || stop.name.split(",")[0].trim(),
        fullName: stop.name,
        latitude: stop.latitude ?? null,
        longitude: stop.longitude ?? null,
        nights: Math.max(1, Number(stop.nights) || 1),
      };
    })
    .filter(Boolean);

  const stops = [primaryStop, ...extraStops];
  if (stops.length === 1 || daysCount <= 1) {
    return Array.from({ length: daysCount }, (_, i) => ({
      dayNumber: i + 1,
      cityName: primaryStop.name,
      fullName: primaryStop.fullName,
      latitude: primaryStop.latitude,
      longitude: primaryStop.longitude,
      isTransitionDay: false,
    }));
  }

  const totalExtraNights = extraStops.reduce((s, x) => s + x.nights, 0);
  const primaryShare = Math.max(1, daysCount - Math.min(daysCount - 1, totalExtraNights));
  const allocations = [primaryShare];
  let used = primaryShare;
  for (const extra of extraStops) {
    const remaining = Math.max(0, daysCount - used);
    const share = remaining > 0 ? Math.min(remaining, extra.nights) : 0;
    allocations.push(share);
    used += share;
  }

  const dayPlans = [];
  let cursorStop = 0;
  let remainingInStop = allocations[0];
  for (let d = 1; d <= daysCount; d++) {
    while (remainingInStop <= 0 && cursorStop < stops.length - 1) {
      cursorStop += 1;
      remainingInStop = allocations[cursorStop];
    }
    const current = stops[cursorStop] || primaryStop;
    const prev = dayPlans[dayPlans.length - 1];
    dayPlans.push({
      dayNumber: d,
      cityName: current.name,
      fullName: current.fullName,
      latitude: current.latitude,
      longitude: current.longitude,
      isTransitionDay: Boolean(prev && prev.cityName !== current.name),
    });
    remainingInStop -= 1;
  }
  return dayPlans;
}

/**
 * Compute end-to-end Door-to-Door logistics, stay anchor, TransportSegment records,
 * and backwards return deadline cutoffs.
 */
export function buildDoorToDoorJourneyPlan({
  trip,
  resolvedDestination,
  transportData,
  staysData,
  reservations = [],
  daysCount,
}) {
  const originName = trip.originName || "Starting Location";
  const originLabel = `${originName} (${originTypeLabel(trip.originLocationType)})`;
  const returnName = trip.returnLocationName?.trim() || originName;
  const destCity =
    resolvedDestination?.resolvedCity ||
    trip.destinationCity ||
    String(trip.destinationName || "").split(",")[0].trim();

  const straightKm = haversineDistanceKm(
    trip.originLat,
    trip.originLng,
    resolvedDestination?.resolvedLat ?? trip.destinationLat,
    resolvedDestination?.resolvedLng ?? trip.destinationLng
  );
  const estDistanceKm =
    transportData?.estimatedDistanceKm ??
    (straightKm != null ? Math.round(straightKm * 1.25) : 320);
  const localOnly =
    originName.split(",")[0].trim().toLowerCase() === destCity.toLowerCase() ||
    (straightKm != null && straightKm < 25);

  const primaryMode = pickPrimaryIntercityMode(trip.transportModes, estDistanceKm);
  const matchedOption =
    transportData?.options?.find((o) => o.mode === primaryMode) ||
    transportData?.options?.find((o) => ["TRAIN", "BUS", "FLIGHT", "CAR"].includes(o.mode)) ||
    null;

  const isFlight = primaryMode === "FLIGHT";
  const isTrain = primaryMode === "TRAIN";
  const isBus = primaryMode === "BUS";

  const hubCheckInBufferMin = localOnly ? 10 : isFlight ? 120 : isTrain ? 40 : isBus ? 30 : 15;
  const localHubTransferMin = localOnly ? 20 : isFlight ? 50 : 35;
  const contingencyMin = localOnly ? 10 : isFlight ? 30 : 20;
  const transitDurationMin = localOnly
    ? 25
    : matchedOption?.estimatedDurationHours
      ? Math.round(matchedOption.estimatedDurationHours * 60)
      : fallbackDurationMinutes(primaryMode, estDistanceKm);

  const travellers = Math.max(1, (trip.adultsCount || 1) + (trip.childrenCount || 0));
  const currency = trip.currency || "INR";
  const defaultFareInr = localOnly
    ? 0
    : matchedOption
      ? matchedOption.isPerPerson === false
        ? matchedOption.estimatedFarePerGroupInr
        : matchedOption.estimatedFarePerPersonInr * travellers
      : { FLIGHT: 4500, TRAIN: 1100, BUS: 1200, CAR: 3800 }[primaryMode] *
        (primaryMode === "CAR" ? 1 : travellers);
  const estFareMinor = convertInrToTripMinor(defaultFareInr || 0, currency);

  // Stay anchor: honor user's pre-booked ACCOMMODATION reservation if present
  const stayReservation = reservations.find((r) => r.entityType === "ACCOMMODATION");
  const chosenStayOpt =
    staysData?.results?.find((r) => r.tier === trip.travelStyle) ||
    staysData?.results?.[0] ||
    null;
  const baseStay =
    daysCount > 1 && trip.includesAccommodation !== false
      ? {
          name: stayReservation?.title || chosenStayOpt?.name || `${destCity} Base Accommodation`,
          address: stayReservation?.detailsJson?.address || `${destCity}, ${resolvedDestination?.resolvedCountry || ""}`.trim().replace(/,$/, ""),
          latitude: resolvedDestination?.resolvedLat ?? trip.destinationLat ?? null,
          longitude: resolvedDestination?.resolvedLng ?? trip.destinationLng ?? null,
          checkInTime: stayReservation?.detailsJson?.time || "14:00",
          checkOutTime: "11:00",
          breakfastIncluded: trip.travelStyle !== "BUDGET",
          luggageStorage: true,
          nightlyRate: chosenStayOpt?.estimatedNightlyRate || 0,
          totalCost: chosenStayOpt?.estimatedTotalCost || 0,
          bookingUrl: stayReservation?.referenceUrl || chosenStayOpt?.bookingUrl || null,
          provider: stayReservation?.provider || staysData?.sourceProvider || "curated-budget-estimator",
          isConfirmed: Boolean(stayReservation),
          confirmationCode: stayReservation?.confirmationCode || null,
          disclaimer: staysData?.disclaimer || "Estimate only — confirm live room availability before booking.",
        }
      : null;

  const timingWarnings = [];
  const assumptions = [];
  const dayLogistics = new Map();
  const addLogistics = (dayNum, block) => {
    if (!dayLogistics.has(dayNum)) dayLogistics.set(dayNum, []);
    dayLogistics.get(dayNum).push(block);
  };

  // 1. OUTBOUND CALCULATION
  const explicitOriginDepMin = parseTimeToMinutes(trip.originDepartureTime);
  const explicitArrivalMin = parseTimeToMinutes(trip.arrivalTime);
  const wakeMin = parseTimeToMinutes(trip.preferredWakeTime) ?? 8 * 60 + 30;
  const preferredEndMin =
    parseTimeToMinutes(trip.preferredEndTime) ?? (trip.pace === "RELAXED" ? 20 * 60 + 30 : 21 * 60 + 30);

  let computedArrivalMin = explicitArrivalMin;
  let effectiveOriginDepMin = explicitOriginDepMin;
  let outboundOvernight = false;

  if (computedArrivalMin == null && effectiveOriginDepMin != null) {
    const rawArrive =
      effectiveOriginDepMin + localHubTransferMin + hubCheckInBufferMin + transitDurationMin;
    if (rawArrive >= 1440) {
      outboundOvernight = true;
      computedArrivalMin = rawArrive % 1440;
      assumptions.push(
        `Departing ${originName} at ${trip.originDepartureTime} via ${primaryMode.toLowerCase()} (~${Math.round(transitDurationMin / 60 * 10) / 10}h) reaches ${destCity} the next morning around ${formatMinutesToTime(computedArrivalMin)}.`
      );
    } else {
      computedArrivalMin = rawArrive;
    }
  } else if (computedArrivalMin != null && effectiveOriginDepMin == null && !localOnly) {
    const derivedDep =
      computedArrivalMin - (localHubTransferMin + hubCheckInBufferMin + transitDurationMin);
    if (derivedDep < 0) {
      outboundOvernight = true;
      effectiveOriginDepMin = ((derivedDep % 1440) + 1440) % 1440;
      assumptions.push(
        `Estimated overnight departure from ${originName} the evening prior (~${formatMinutesToTime(effectiveOriginDepMin)}) to reach ${destCity} by ${trip.arrivalTime}.`
      );
    } else {
      effectiveOriginDepMin = derivedDep;
    }
  }

  const outboundHubTransferDest = localOnly ? 15 : isFlight ? 45 : 30;
  const freshenUpMin = daysCount > 1 && baseStay ? 30 : 15;
  const day1AvailableStartMin =
    computedArrivalMin != null
      ? Math.min(22 * 60, computedArrivalMin + outboundHubTransferDest + freshenUpMin)
      : wakeMin;

  const hasExplicitOutboundTiming = Boolean(
    trip.originDepartureTime ||
      trip.arrivalTime ||
      reservations.some((r) => r.entityType === "TRANSPORT")
  );
  const hasExplicitReturnTiming = Boolean(
    trip.departureTime ||
      trip.requiredReturnTime ||
      reservations.some((r) => r.entityType === "TRANSPORT")
  );

  if (!localOnly && hasExplicitOutboundTiming) {
    const depTimeStr =
      effectiveOriginDepMin != null ? formatMinutesToTime(effectiveOriginDepMin) : "06:30";
    const arrTimeStr =
      computedArrivalMin != null ? formatMinutesToTime(computedArrivalMin) : "11:00";

    if (effectiveOriginDepMin != null && !outboundOvernight && effectiveOriginDepMin + 20 < (computedArrivalMin ?? 1440)) {
      addLogistics(1, {
        candidateId: "anchor:origin-departure",
        title: `Depart ${originName} for ${isFlight ? "Airport" : isTrain ? "Station" : "Transit Hub"}`,
        description: `Leave ${originLabel} with ${hubCheckInBufferMin} min check-in/boarding buffer ahead of your ${primaryMode.toLowerCase()} departure.`,
        activityType: "TRANSPORTATION",
        anchorType: "ORIGIN_DEPARTURE",
        priority: "MUST_VISIT",
        locationName: originName,
        address: originName,
        latitude: trip.originLat ?? null,
        longitude: trip.originLng ?? null,
        startMinute: Math.max(0, effectiveOriginDepMin),
        endMinute: Math.max(15, effectiveOriginDepMin + localHubTransferMin),
        estimatedCost: 0,
        costBasis: "Local origin-to-hub transfer allowance.",
        transportationMode: primaryMode,
        verificationStatus: "ESTIMATED",
        isLocked: true,
        isIndoor: true,
      });
    }

    const transitStart =
      outboundOvernight || effectiveOriginDepMin == null
        ? Math.max(0, (computedArrivalMin ?? 660) - Math.min(transitDurationMin, 180))
        : Math.min(1380, effectiveOriginDepMin + localHubTransferMin + Math.min(hubCheckInBufferMin, 45));
    const transitEnd =
      computedArrivalMin != null && computedArrivalMin > transitStart
        ? computedArrivalMin
        : Math.min(1430, transitStart + Math.min(transitDurationMin, 180));

    if (transitEnd > transitStart + 10) {
      addLogistics(1, {
        candidateId: "anchor:outbound-transit",
        title: `${primaryMode} Journey: ${originName.split(",")[0]} → ${destCity}`,
        description: `${outboundOvernight ? "Overnight " : ""}${primaryMode.toLowerCase()} leg (~${estDistanceKm} km, estimated ~${Math.round((transitDurationMin / 60) * 10) / 10}h). Planning estimate — verify live schedule & seat availability before booking.`,
        activityType: "TRANSPORTATION",
        anchorType: "OUTBOUND_TRANSIT",
        priority: "MUST_VISIT",
        locationName: `${destCity} Arrival Hub`,
        address: `${destCity}, ${resolvedDestination?.resolvedCountry || ""}`.trim().replace(/,$/, ""),
        latitude: resolvedDestination?.resolvedLat ?? null,
        longitude: resolvedDestination?.resolvedLng ?? null,
        startMinute: transitStart,
        endMinute: transitEnd,
        estimatedCost: 0,
        costBasis: "Booked/estimated under outbound intercity transport summary.",
        transportationMode: primaryMode,
        bookingRequired: ["FLIGHT", "TRAIN", "BUS"].includes(primaryMode),
        verificationStatus: "ESTIMATED",
        isLocked: true,
        isIndoor: true,
      });
    }

    if (computedArrivalMin != null && computedArrivalMin >= 18 * 60) {
      timingWarnings.push(
        `Day 1 arrival around ${arrTimeStr} leaves limited sightseeing daylight; focusing Day 1 on check-in and relaxed evening dinner.`
      );
    }
    assumptions.push(
      `Outbound window: leave ${originName.split(",")[0]} ~${depTimeStr}, reach ${destCity} ~${arrTimeStr}, begin exploration ~${formatMinutesToTime(day1AvailableStartMin)}.`
    );
  }

  // 2. REVERSE RETURN DEADLINE CALCULATION
  const explicitDepartureMin = parseTimeToMinutes(trip.departureTime);
  const explicitReturnDeadlineMin = parseTimeToMinutes(trip.requiredReturnTime);
  const localEndDate = trip.localEndDate || toIsoDateStr(trip.endDate);
  const localReqDate = toIsoDateStr(trip.requiredReturnDate) || localEndDate;

  let returnDepartDayNumber = daysCount;
  let lastDaySightseeingCutoffMin = preferredEndMin;
  let returnLeavingHubMin = explicitDepartureMin;
  let returnArrivalClockMin = explicitReturnDeadlineMin;
  let returnArrivesNextDay = false;

  if (explicitReturnDeadlineMin != null && trip.isRoundTrip !== false) {
    const extraReturnDays = Math.max(0, diffCalendarDays(localEndDate, localReqDate));
    const deadlineAbsMin = (daysCount - 1 + extraReturnDays) * 1440 + explicitReturnDeadlineMin;
    const totalBackMinutes =
      localHubTransferMin + contingencyMin + transitDurationMin;
    const hubDepartureAbsMin = deadlineAbsMin - totalBackMinutes;

    if (hubDepartureAbsMin < 0) {
      timingWarnings.push(
        `Required return arrival (${localReqDate} ${trip.requiredReturnTime}) does not leave enough transit time from ${destCity} (~${Math.round(transitDurationMin / 60)}h needed). Consider extending trip dates or switching to a faster mode.`
      );
      lastDaySightseeingCutoffMin = Math.min(preferredEndMin, 12 * 60);
    } else {
      const targetDayIdx = Math.floor(hubDepartureAbsMin / 1440); // 0-indexed
      const hubDepClock = hubDepartureAbsMin - targetDayIdx * 1440;
      const computedDayNum = Math.min(daysCount, Math.max(1, targetDayIdx + 1));

      returnDepartDayNumber = computedDayNum;
      returnArrivesNextDay = Math.floor(deadlineAbsMin / 1440) > targetDayIdx;

      const rawCutoff = hubDepClock - hubCheckInBufferMin - outboundHubTransferDest;
      if (rawCutoff < wakeMin + 60 && computedDayNum > 1) {
        // Depart night before if same-morning cutoff leaves zero daytime
        returnDepartDayNumber = computedDayNum - 1;
        returnLeavingHubMin = Math.max(19 * 60, 22 * 60);
        lastDaySightseeingCutoffMin = Math.min(preferredEndMin, returnLeavingHubMin - hubCheckInBufferMin - outboundHubTransferDest);
        returnArrivesNextDay = true;
      } else {
        returnLeavingHubMin = hubDepClock;
        const effectiveLeave =
          computedDayNum === daysCount && explicitDepartureMin != null
            ? Math.min(explicitDepartureMin, hubDepClock)
            : hubDepClock;
        returnLeavingHubMin = effectiveLeave;
        lastDaySightseeingCutoffMin = Math.max(
          wakeMin + 45,
          Math.min(preferredEndMin, effectiveLeave - hubCheckInBufferMin - outboundHubTransferDest)
        );
      }

      const arrivesOnLabel = returnArrivesNextDay ? "next morning " : "";
      assumptions.push(
        `Solved backwards from ${returnName} deadline (${localReqDate} ${trip.requiredReturnTime}): sightseeing ends by ${formatMinutesToTime(lastDaySightseeingCutoffMin)} on Day ${returnDepartDayNumber}; board ${primaryMode.toLowerCase()} by ${formatMinutesToTime(returnLeavingHubMin)} to reach ${returnName} (${arrivesOnLabel}${formatMinutesToTime(Math.max(0, explicitReturnDeadlineMin - contingencyMin))}) with ${contingencyMin}m cushion.`
      );
    }
  } else if (explicitDepartureMin != null) {
    lastDaySightseeingCutoffMin = Math.min(
      preferredEndMin,
      explicitDepartureMin - (isFlight ? 150 : 75)
    );
    returnLeavingHubMin = explicitDepartureMin;
  }

  if (
    trip.isRoundTrip !== false &&
    !localOnly &&
    hasExplicitReturnTiming
  ) {
    const hubDepMin = returnLeavingHubMin ?? Math.min(20 * 60, preferredEndMin);
    const arrivalAtReturnMin =
      returnArrivalClockMin ?? ((hubDepMin + transitDurationMin + localHubTransferMin) % 1440);
    const transitBlockEnd = returnArrivesNextDay
      ? Math.min(23 * 60 + 50, hubDepMin + 120)
      : Math.min(23 * 60 + 50, hubDepMin + Math.min(transitDurationMin, 180));

    addLogistics(returnDepartDayNumber, {
      candidateId: "anchor:return-transit",
      title: `${primaryMode} Return: ${destCity} → ${returnName.split(",")[0]}`,
      description: `Depart ${destCity} ~${formatMinutesToTime(hubDepMin)} (${hubCheckInBufferMin}m boarding buffer prior) to reach ${returnName}${explicitReturnDeadlineMin != null ? ` before your ${trip.requiredReturnTime} deadline` : ""}.`,
      activityType: "TRANSPORTATION",
      anchorType: "RETURN_TRANSIT",
      priority: "MUST_VISIT",
      locationName: returnName,
      address: returnName,
      latitude: trip.returnLat ?? trip.originLat ?? null,
      longitude: trip.returnLng ?? trip.originLng ?? null,
      startMinute: Math.max(0, hubDepMin),
      endMinute: Math.max(hubDepMin + 30, transitBlockEnd),
      estimatedCost: 0,
      costBasis: "Booked/estimated under return intercity transport summary.",
      transportationMode: primaryMode,
      bookingRequired: ["FLIGHT", "TRAIN", "BUS"].includes(primaryMode),
      verificationStatus: "ESTIMATED",
      isLocked: true,
      isIndoor: true,
    });

    if (returnDepartDayNumber < daysCount) {
      addLogistics(daysCount, {
        candidateId: "anchor:return-arrival",
        title: `Arrive at ${returnName.split(",")[0]} (Before ${trip.requiredReturnTime || formatMinutesToTime(arrivalAtReturnMin)})`,
        description: `Last-mile transfer from arrival station/hub to ${returnName} allowing ${contingencyMin}m contingency cushion before your commitment.`,
        activityType: "TRANSPORTATION",
        anchorType: "RETURN_ARRIVAL",
        priority: "MUST_VISIT",
        locationName: returnName,
        address: returnName,
        latitude: trip.returnLat ?? trip.originLat ?? null,
        longitude: trip.returnLng ?? trip.originLng ?? null,
        startMinute: Math.max(60, (returnArrivalClockMin ?? 480) - localHubTransferMin - contingencyMin),
        endMinute: Math.max(90, returnArrivalClockMin ?? 480),
        estimatedCost: 0,
        costBasis: "Included in local return transfer allowance.",
        transportationMode: "TAXI",
        verificationStatus: "ESTIMATED",
        isLocked: true,
        isIndoor: true,
      });
    }
  }

  // Build structured TransportSegment seeds for database persistence
  const transportSegmentSeeds = [];
  if (!localOnly && trip.includesTransport !== false) {
    transportSegmentSeeds.push({
      direction: "OUTBOUND",
      dayNumber: 1,
      mode: primaryMode,
      originName,
      destinationName: destCity,
      originLat: trip.originLat ?? null,
      originLng: trip.originLng ?? null,
      destinationLat: resolvedDestination?.resolvedLat ?? trip.destinationLat ?? null,
      destinationLng: resolvedDestination?.resolvedLng ?? trip.destinationLng ?? null,
      boardingPoint: `${originName.split(",")[0]} ${isFlight ? "Airport" : isTrain ? "Railway Junction" : "Central Hub"}`,
      droppingPoint: `${destCity} ${isFlight ? "Airport" : isTrain ? "Station" : "Transit Point"}`,
      checkInLeadMin: hubCheckInBufferMin,
      departureTime: effectiveOriginDepMin != null ? formatMinutesToTime(effectiveOriginDepMin) : null,
      arrivalTime: computedArrivalMin != null ? formatMinutesToTime(computedArrivalMin) : null,
      durationMinutes: transitDurationMin,
      estimatedFareMinor: BigInt(estFareMinor),
      currency,
      bookingUrl: matchedOption?.bookingUrl || buildDirectionsUrl(originName, destCity, primaryMode),
      verificationStatus: "ESTIMATED",
      isConfirmed: false,
      alternatives: (transportData?.options || [])
        .filter((o) => o.mode !== primaryMode && ["FLIGHT", "TRAIN", "BUS", "CAR"].includes(o.mode))
        .slice(0, 2)
        .map((o) => ({
          mode: o.mode,
          label: o.label,
          estimatedDurationHours: o.estimatedDurationHours,
        })),
      notes: transportData?.disclaimer || "Planning estimate — verify live schedules before booking.",
    });

    if (trip.isRoundTrip !== false) {
      transportSegmentSeeds.push({
        direction: "RETURN",
        dayNumber: returnDepartDayNumber,
        mode: primaryMode,
        originName: destCity,
        destinationName: returnName,
        originLat: resolvedDestination?.resolvedLat ?? trip.destinationLat ?? null,
        originLng: resolvedDestination?.resolvedLng ?? trip.destinationLng ?? null,
        destinationLat: trip.returnLat ?? trip.originLat ?? null,
        destinationLng: trip.returnLng ?? trip.originLng ?? null,
        boardingPoint: `${destCity} ${isFlight ? "Airport" : isTrain ? "Station" : "Transit Point"}`,
        droppingPoint: `${returnName.split(",")[0]} ${isFlight ? "Airport" : isTrain ? "Railway Junction" : "Drop Point"}`,
        checkInLeadMin: hubCheckInBufferMin,
        departureTime: returnLeavingHubMin != null ? formatMinutesToTime(returnLeavingHubMin) : null,
        arrivalTime: returnArrivalClockMin != null ? formatMinutesToTime(returnArrivalClockMin) : null,
        durationMinutes: transitDurationMin,
        estimatedFareMinor: BigInt(estFareMinor),
        currency,
        bookingUrl: matchedOption?.bookingUrl || buildDirectionsUrl(destCity, returnName, primaryMode),
        verificationStatus: "ESTIMATED",
        isConfirmed: false,
        alternatives: [],
        notes: explicitReturnDeadlineMin
          ? `Reverse-scheduled for arrival at ${returnName} by ${trip.requiredReturnTime}.`
          : "Estimated return window — confirm live departure times.",
      });
    }
  }

  return {
    originName,
    returnName,
    destCity,
    localOnly,
    primaryMode,
    estDistanceKm,
    day1AvailableStartMin,
    lastDaySightseeingCutoffMin,
    returnDepartDayNumber,
    returnArrivesNextDay,
    baseStay,
    dayLogistics,
    transportSegmentSeeds,
    timingWarnings,
    assumptions,
    advisories: transportData?.advisories || [],
  };
}
