import { BadRequestError } from "@/lib/errors";
import { haversineDistanceKm } from "@/lib/recommendations";
import { convertInrToTripMinor } from "./budget-calculator";
import { formatMinutesToTime, parseTimeToMinutes, resolveDayLocalDate } from "./time-scheduler";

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
  if (val instanceof Date)
    return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10);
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

function localDateTimeParts(date, timezone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value])
  );
  return {
    date: [parts.year, parts.month, parts.day].join("-"),
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

function resolveLocalInstant(date, time, timezone) {
  const requested = new Date(date + "T" + time + ":00Z");
  let candidate = requested;
  for (let attempt = 0; attempt < 3; attempt++) {
    const local = localDateTimeParts(candidate, timezone);
    const difference =
      diffCalendarDays(local.date, date) * 1440 + parseTimeToMinutes(time) - local.minute;
    if (difference === 0) return candidate;
    candidate = new Date(candidate.getTime() + difference * 60_000);
  }
  return null;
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
  const safeKm = Math.max(1, km);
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
    name:
      trip.destinationCity ||
      String(trip.destinationName || "")
        .split(",")[0]
        .trim(),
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
  dayPlans = [],
}) {
  const originName = trip.originName || "Starting Location";
  const returnName = trip.returnLocationName?.trim() || originName;
  const destCity =
    resolvedDestination?.resolvedCity ||
    trip.destinationCity ||
    String(trip.destinationName || "")
      .split(",")[0]
      .trim();

  const straightKm = haversineDistanceKm(
    trip.originLat,
    trip.originLng,
    resolvedDestination?.resolvedLat ?? trip.destinationLat,
    resolvedDestination?.resolvedLng ?? trip.destinationLng
  );
  const estDistanceKm = transportData?.usesFallbackDistance
    ? straightKm == null
      ? null
      : Math.ceil(straightKm * 1.25)
    : (transportData?.estimatedDistanceKm ??
      (straightKm == null ? null : Math.ceil(straightKm * 1.25)));
  const sameCity = originName.split(",")[0].trim().toLowerCase() === destCity.toLowerCase();
  const localOnly = sameCity || (straightKm != null && straightKm < 25);
  const primaryMode = localOnly
    ? "CAR"
    : pickPrimaryIntercityMode(trip.transportModes, estDistanceKm ?? undefined);
  const matchedOption = transportData?.options?.find((option) => option.mode === primaryMode);
  const isFlight = primaryMode === "FLIGHT";
  const hubCheckIn =
    localOnly || primaryMode === "CAR" ? 0 : isFlight ? 120 : primaryMode === "TRAIN" ? 40 : 30;
  const hubTransfer = localOnly ? 20 : primaryMode === "CAR" ? 0 : isFlight ? 45 : 30;
  const contingency = isFlight ? 30 : 20;
  const duration = localOnly
    ? 25
    : estDistanceKm == null
      ? null
      : matchedOption?.estimatedDurationHours > 0
        ? Math.ceil(matchedOption.estimatedDurationHours * 60)
        : fallbackDurationMinutes(primaryMode, estDistanceKm);

  const startDate = trip.localStartDate || toIsoDateStr(trip.startDate);
  const endDate = trip.localEndDate || toIsoDateStr(trip.endDate);
  const dayMinutes = 1440;
  const lastDayStart = (daysCount - 1) * dayMinutes;
  const dayOf = (minute) => Math.floor(minute / dayMinutes) + 1;
  const clock = (minute) => formatMinutesToTime(((minute % dayMinutes) + dayMinutes) % dayMinutes);
  const dateAt = (minute) => resolveDayLocalDate(startDate, dayOf(minute));
  const stamp = (minute) => `${dateAt(minute)} ${clock(minute)}`;
  const wake = parseTimeToMinutes(trip.preferredWakeTime) ?? 510;
  const preferredEnd =
    parseTimeToMinutes(trip.preferredEndTime) ?? (trip.pace === "RELAXED" ? 1230 : 1290);
  const startClock = parseTimeToMinutes(trip.originDepartureTime);
  const arrivalClock = parseTimeToMinutes(trip.arrivalTime);
  const departureClock = parseTimeToMinutes(trip.departureTime);
  const deadlineClock =
    trip.isRoundTrip === false ? null : parseTimeToMinutes(trip.requiredReturnTime);
  const tripZone = trip.timezone || resolvedDestination?.timezone || "Asia/Kolkata";
  const timingWarnings = [];
  const assumptions = [];
  const dayLogistics = new Map();
  const windows = new Map();
  const destination = {
    name: trip.destinationName || destCity,
    latitude: resolvedDestination?.resolvedLat ?? trip.destinationLat ?? null,
    longitude: resolvedDestination?.resolvedLng ?? trip.destinationLng ?? null,
  };
  const confirmedOut = trip.transportSegments?.find(
    (leg) => leg.legType === "OUTBOUND" && leg.isConfirmed
  );
  const confirmedBack =
    trip.isRoundTrip === false
      ? null
      : trip.transportSegments?.find((leg) => leg.legType === "RETURN" && leg.isConfirmed);
  const toTripMinute = (value) => {
    if (!value || !startDate) return null;
    const parts = localDateTimeParts(new Date(value), tripZone);
    return diffCalendarDays(startDate, parts.date) * dayMinutes + parts.minute;
  };
  const toInstant = (minute) => {
    if (minute == null || !startDate) return null;
    const instant = resolveLocalInstant(dateAt(minute), clock(minute), tripZone);
    if (!instant)
      throw new BadRequestError(
        "A travel time falls during a clock change in the destination time zone. Choose a valid local time."
      );
    return instant;
  };
  const shiftByElapsed = (minute, duration) => {
    const instant = toInstant(minute);
    return instant
      ? toTripMinute(new Date(instant.getTime() + duration * 60_000))
      : minute + duration;
  };
  const arrivingAfter = (confirmedOut?.mode || primaryMode) === "FLIGHT" ? 90 : localOnly ? 30 : 45;

  const enteredArrivalDay = diffCalendarDays(startDate, trip.arrivalDate);
  let arrival =
    arrivalClock == null
      ? toTripMinute(confirmedOut?.arriveAtUtc)
      : enteredArrivalDay * dayMinutes + arrivalClock;
  let outboundStart = startClock ?? toTripMinute(confirmedOut?.departAtUtc);
  if (arrival == null && outboundStart != null && duration != null) {
    arrival = shiftByElapsed(
      outboundStart,
      (startClock == null ? 0 : hubCheckIn + hubTransfer) + duration
    );
  }
  if (arrival == null && trip.arrivalDate) {
    if (outboundStart != null) {
      throw new BadRequestError("Enter your destination arrival time to plan around this journey.");
    }
    arrival = enteredArrivalDay * dayMinutes + wake;
    assumptions.push(
      `Arrival time is flexible. Day plans start on ${trip.arrivalDate} at your usual morning start.`
    );
  }
  if (arrival == null && outboundStart != null) {
    throw new BadRequestError(
      "Enter your arrival date and time so the planner can work around your outbound journey."
    );
  }
  if (arrival == null) {
    assumptions.push(
      "Arrival time is flexible. Day 1 starts at your usual morning start. Add an arrival time when your transport is known."
    );
  } else if (dayOf(arrival) < 1 || dayOf(arrival) > daysCount) {
    throw new BadRequestError(
      "Your destination arrival falls outside the trip dates. Update the arrival time or extend the trip."
    );
  }
  if (arrival != null && trip.arrivalDate && dayOf(arrival) !== enteredArrivalDay + 1) {
    throw new BadRequestError(
      "The estimated arrival falls on a different date. Enter the time shown on your booking or change the arrival date."
    );
  }
  if (
    outboundStart == null &&
    arrival != null &&
    (arrivalClock != null || confirmedOut) &&
    duration != null
  ) {
    outboundStart = shiftByElapsed(arrival, -duration - hubTransfer - hubCheckIn);
  }
  if (outboundStart != null && arrival != null && outboundStart > arrival) {
    throw new BadRequestError(
      "Your arrival precedes your outbound departure. Check the dates and times."
    );
  }

  const arrivalDayNumber = arrival == null ? 1 : dayOf(arrival);
  const ready =
    arrival == null || (arrivalClock == null && outboundStart == null && !confirmedOut)
      ? (arrival ?? wake)
      : shiftByElapsed(arrival, arrivingAfter);
  const deadline =
    deadlineClock == null
      ? null
      : diffCalendarDays(startDate, toIsoDateStr(trip.requiredReturnDate) || endDate) * dayMinutes +
        deadlineClock;
  const confirmedDeparture = toTripMinute(confirmedBack?.departAtUtc);
  const confirmedArrival = toTripMinute(confirmedBack?.arriveAtUtc);
  const fixedDeparture =
    departureClock == null ? confirmedDeparture : lastDayStart + departureClock;
  const returnPoint = {
    name: returnName,
    latitude: trip.returnLat ?? (trip.returnLocationName ? null : trip.originLat),
    longitude: trip.returnLng ?? (trip.returnLocationName ? null : trip.originLng),
  };
  function returnFrom(dayNumber) {
    return (
      dayPlans.find((day) => day.dayNumber === dayNumber) || {
        fullName: destination.name,
        ...destination,
      }
    );
  }
  function returnDuration(place) {
    if (trip.isRoundTrip === false) return null;
    if (
      place.fullName === destination.name &&
      (!trip.returnLocationName || trip.returnLocationName === originName)
    )
      return duration;
    const km = haversineDistanceKm(
      place.latitude,
      place.longitude,
      returnPoint.latitude,
      returnPoint.longitude
    );
    if (
      km == null &&
      trip.returnLocationName &&
      /,\s*[^,]+$/.test(trip.returnLocationName) &&
      trip.returnLocationName.split(",").at(-1).trim().toLowerCase() ===
        originName.split(",")[0].trim().toLowerCase()
    ) {
      return duration == null ? null : duration + 20;
    }
    return km == null ? null : fallbackDurationMinutes(primaryMode, km * 1.25);
  }

  let leaving = fixedDeparture;
  let returnCity = returnFrom(leaving == null ? daysCount : dayOf(leaving));
  let returnTripDuration = returnDuration(returnCity);
  if (deadline != null && leaving == null) {
    for (let day = daysCount; day >= arrivalDayNumber; day--) {
      const place = returnFrom(day);
      const minutes = returnDuration(place);
      if (minutes == null) continue;
      const latest = Math.min(
        day * dayMinutes - 1,
        shiftByElapsed(deadline, -minutes - hubTransfer - contingency)
      );
      if (latest >= (day - 1) * dayMinutes && latest > (arrival ?? 0)) {
        leaving = latest;
        returnCity = place;
        returnTripDuration = minutes;
        break;
      }
    }
    if (leaving == null) {
      throw new BadRequestError(
        "The planner could not fit a return journey before your deadline. Check the return location, change the deadline, or enter a booked departure time."
      );
    }
  }
  if (
    leaving != null &&
    (dayOf(leaving) < 1 || dayOf(leaving) > daysCount || (arrival != null && leaving <= arrival))
  ) {
    throw new BadRequestError(
      "Your destination departure must fall within the trip and after your arrival."
    );
  }
  const returnDepartDayNumber = leaving == null ? daysCount : dayOf(leaving);
  const departureBuffer =
    leaving == null
      ? null
      : (confirmedBack?.checkInLeadMin ??
        (localOnly ? 30 : primaryMode === "CAR" ? 30 : hubCheckIn + hubTransfer + 15));
  const leaveForDeparture = leaving == null ? null : shiftByElapsed(leaving, -departureBuffer);
  const returnArrival =
    confirmedArrival != null
      ? shiftByElapsed(confirmedArrival, hubTransfer)
      : leaving != null && returnTripDuration != null
        ? shiftByElapsed(leaving, returnTripDuration + hubTransfer)
        : null;
  if (leaveForDeparture != null && arrival != null && leaveForDeparture < ready) {
    throw new BadRequestError(
      "Your arrival and departure buffers overlap. Check the entered travel times."
    );
  }
  if (
    deadline != null &&
    (leaving >= deadline ||
      (returnArrival != null && shiftByElapsed(returnArrival, contingency) > deadline))
  ) {
    throw new BadRequestError(
      "Your departure and return deadline do not leave enough time for the return journey and its buffer. Check the booked times or update the deadline."
    );
  }
  if (deadline != null && returnArrival == null) {
    timingWarnings.push(
      "The return arrival is unknown. Check your booked arrival and onward transfer against your return deadline."
    );
  }
  if (arrival != null && (arrivalClock != null || outboundStart != null || confirmedOut)) {
    const arrivalBasis =
      arrivalClock != null ? "Entered" : confirmedOut?.arriveAtUtc ? "Booked" : "Estimated";
    assumptions.push(
      `${arrivalBasis} arrival ${stamp(arrival)}. Allow ${arrivingAfter} min before your first visit.`
    );
  }
  if (leaving != null && departureClock == null && !confirmedBack) {
    assumptions.push(
      `Solved backwards from your ${stamp(deadline)} deadline. Estimated latest departure is ${stamp(leaving)}, including a ${contingency} min return buffer.`
    );
  }
  if (leaving == null) {
    assumptions.push(
      "Departure time is flexible. Add your booked departure to reserve time for the final transfer."
    );
  }
  if (leaving != null && !confirmedBack && returnArrival != null) {
    assumptions.push(
      `Estimated return arrival ${stamp(returnArrival)}. Check schedules and availability before booking.`
    );
  }

  function addBlock(
    key,
    from,
    to,
    title,
    description,
    anchorType,
    locationName,
    mode = primaryMode
  ) {
    if (from == null || to == null) return;
    for (let day = Math.max(1, dayOf(from)); day <= Math.min(daysCount, dayOf(to - 1)); day++) {
      const base = (day - 1) * dayMinutes;
      const startMinute = Math.max(0, from - base);
      const endMinute = Math.min(dayMinutes, to - base);
      if (endMinute <= startMinute) continue;
      const blocks = dayLogistics.get(day) || [];
      blocks.push({
        candidateId: `anchor:${key}:${day}`,
        title,
        description,
        activityType: "TRANSPORTATION",
        anchorType,
        priority: "MUST_VISIT",
        locationName,
        startMinute,
        endMinute,
        estimatedCost: 0,
        costBasis: "See the transport budget for available estimates.",
        transportationMode: mode,
        verificationStatus: "ESTIMATED",
        isLocked: true,
      });
      dayLogistics.set(day, blocks);
    }
  }

  if (arrival != null) {
    addBlock(
      "outbound",
      outboundStart ?? arrival,
      arrival,
      `Travel to ${destCity}`,
      "Reserved travel window. Check your booking for the service and boarding point.",
      "OUTBOUND_TRANSIT",
      destCity
    );
    addBlock(
      "arrival",
      arrival,
      ready,
      `Arrive in ${destCity}`,
      `Allow ${arrivingAfter} minutes for arrival and onward transfer.`,
      "ARRIVAL_TRANSFER",
      destCity
    );
  }
  if (leaving != null) {
    addBlock(
      "departure",
      leaveForDeparture,
      leaving,
      `Prepare to leave ${returnCity.cityName || destCity}`,
      `Allow ${departureBuffer} minutes for your transfer and boarding before ${clock(leaving)}.`,
      "DEPARTURE_TRANSFER",
      returnCity.fullName
    );
    addBlock(
      "return",
      leaving,
      returnArrival,
      `Travel to ${returnName}`,
      `Estimated return window ending ${returnArrival == null ? "" : stamp(returnArrival)}. Check your booking for exact times.`,
      "RETURN_TRANSIT",
      returnName
    );
  }

  for (let day = 1; day <= daysCount; day++) {
    const base = (day - 1) * dayMinutes;
    let availableStart = Math.max(wake, ready - base);
    const availableEnd = Math.min(
      preferredEnd,
      leaveForDeparture == null ? preferredEnd : leaveForDeparture - base
    );
    const city = dayPlans[day - 1];
    if (day > arrivalDayNumber && city?.isTransitionDay && availableStart < availableEnd) {
      const previousCity = dayPlans[day - 2];
      const km = haversineDistanceKm(
        previousCity.latitude,
        previousCity.longitude,
        city.latitude,
        city.longitude
      );
      const transferEnd =
        km == null ? availableEnd : availableStart + fallbackDurationMinutes("CAR", km * 1.25);
      addBlock(
        "change-city",
        base + availableStart,
        base + Math.min(transferEnd, availableEnd),
        `Transfer to ${city.cityName}`,
        km == null
          ? "Transfer duration is unavailable. Check your transport before adding visits."
          : `Estimated ground transfer from ${previousCity.cityName}. Confirm the route and departure time.`,
        "CITY_TRANSFER",
        city.fullName,
        "CAR"
      );
      availableStart = transferEnd;
      if (km == null || transferEnd > availableEnd) {
        timingWarnings.push(
          `Day ${day}: The transfer to ${city.cityName} needs confirmation. No visits are scheduled in that window.`
        );
      }
    }
    if (
      availableStart >= availableEnd &&
      (day === arrivalDayNumber || day === returnDepartDayNumber)
    ) {
      timingWarnings.push(`Day ${day}: Your travel times leave no sightseeing window.`);
    }
    windows.set(day, {
      startMinute: availableStart,
      endMinute: availableEnd,
      dayType:
        day === returnDepartDayNumber
          ? "DEPARTURE"
          : day === arrivalDayNumber
            ? "ARRIVAL"
            : day < arrivalDayNumber || day > returnDepartDayNumber || city?.isTransitionDay
              ? "TRANSFER"
              : "EXPLORE",
    });
  }

  const nights = Math.max(0, returnDepartDayNumber - arrivalDayNumber);
  const stayReservation = reservations.find((r) => r.entityType === "ACCOMMODATION");
  const chosenStay =
    staysData?.results?.find((option) => option.tier === trip.travelStyle) ||
    staysData?.results?.[0];
  const baseStay =
    nights > 0 && trip.includesAccommodation !== false
      ? {
          name: stayReservation?.title || "Accommodation to book",
          address: stayReservation?.detailsJson?.address || null,
          latitude: null,
          longitude: null,
          checkInTime: stayReservation?.detailsJson?.time || null,
          checkOutTime: null,
          breakfastIncluded: false,
          luggageStorage: false,
          bookingUrl: stayReservation?.referenceUrl || chosenStay?.bookingUrl || null,
          isConfirmed: Boolean(stayReservation),
        }
      : null;

  const travelers = Math.max(1, (trip.adultsCount || 1) + (trip.childrenCount || 0));
  const currency = trip.currency || "INR";
  const fareInr = matchedOption
    ? matchedOption.isPerPerson === false
      ? matchedOption.estimatedFarePerGroupInr
      : matchedOption.estimatedFarePerPersonInr * travelers
    : 0;
  const transportSegmentSeeds = [];
  function addSegment(legType, from, to, departure, reach, routeFare) {
    transportSegmentSeeds.push({
      legType,
      dayNumber:
        departure == null
          ? legType === "OUTBOUND"
            ? 1
            : daysCount
          : Math.max(1, dayOf(departure)),
      mode: primaryMode,
      originName: from.name,
      originLat: from.latitude ?? null,
      originLng: from.longitude ?? null,
      destinationName: to.name,
      destinationLat: to.latitude ?? null,
      destinationLng: to.longitude ?? null,
      departAtUtc: toInstant(departure),
      arriveAtUtc: toInstant(reach),
      timezone: tripZone,
      checkInLeadMin: hubCheckIn,
      isOvernight: departure != null && reach != null && dayOf(departure) !== dayOf(reach),
      estimatedFareMinor: BigInt(convertInrToTripMinor(routeFare || 0, currency)),
      isPerPerson: false,
      currency,
      bookingUrl: buildDirectionsUrl(from.name, to.name, primaryMode),
      verificationStatus: "ESTIMATED",
      sourceProvider: "ESTIMATE",
      notes: "Planning window. Confirm the exact service, fare and availability with the operator.",
    });
  }
  if (!localOnly && trip.includesTransport && estDistanceKm != null) {
    if (!confirmedOut)
      addSegment(
        "OUTBOUND",
        { name: originName, latitude: trip.originLat, longitude: trip.originLng },
        destination,
        outboundStart,
        arrivalClock == null && outboundStart == null ? null : arrival,
        fareInr
      );
    if (trip.isRoundTrip !== false && !confirmedBack) {
      addSegment(
        "RETURN",
        { ...returnCity, name: returnCity.fullName },
        returnPoint,
        leaving,
        returnArrival,
        returnCity.fullName === destination.name && !trip.returnLocationName ? fareInr : 0
      );
    }
  }

  return {
    originName,
    returnName,
    destCity,
    localOnly,
    primaryMode,
    estDistanceKm,
    arrivalDayNumber,
    returnDepartDayNumber,
    returnArrivesNextDay:
      returnArrival != null && leaving != null && dayOf(returnArrival) > dayOf(leaving),
    lastDaySightseeingCutoffMin: windows.get(returnDepartDayNumber)?.endMinute,
    day1AvailableStartMin: windows.get(1)?.startMinute,
    nights,
    baseStay,
    windows,
    dayLogistics,
    transportSegmentSeeds,
    timingWarnings,
    assumptions,
    advisories: transportData?.advisories || [],
  };
}
