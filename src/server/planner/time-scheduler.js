import { dailyFoodMinor } from "./budget-calculator";

const WEEKDAY_NAMES = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
const SHORT_DAYS = {
  mo: 1,
  mon: 1,
  tu: 2,
  tue: 2,
  we: 3,
  wed: 3,
  th: 4,
  thu: 4,
  fr: 5,
  fri: 5,
  sa: 6,
  sat: 6,
  su: 0,
  sun: 0,
};

/**
 * Parse "HH:MM" to integer minutes since midnight (0..1439).
 * @param {string | null | undefined} hhmm
 * @returns {number | null}
 */
export function parseTimeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== "string") return null;
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Format integer minutes (0..1439) cleanly as "HH:MM".
 */
export function formatMinutesToTime(minutes) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, "0");
  const mm = String(clamped % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

/**
 * Compute destination-local calendar date ("YYYY-MM-DD") for a 1-indexed dayNumber.
 */
export function resolveDayLocalDate(startDate, dayNumber) {
  const baseStr =
    typeof startDate === "string"
      ? startDate.slice(0, 10)
      : new Date(startDate).toISOString().slice(0, 10);
  const base = new Date(`${baseStr}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + dayNumber - 1);
  return base.toISOString().slice(0, 10);
}

/**
 * Parse opening hours string or Google weekdayDescriptions cleanly for a target YYYY-MM-DD date.
 */
export function evaluateOpeningHoursForDate({
  openingHoursText,
  weeklyClosedDays = [],
  localDate,
}) {
  const dateObj = new Date(`${localDate}T12:00:00Z`);
  const dowIdx = dateObj.getUTCDay();
  const dowName = WEEKDAY_NAMES[dowIdx];

  if (
    Array.isArray(weeklyClosedDays) &&
    weeklyClosedDays.some((d) => String(d).toLowerCase().includes(dowName))
  ) {
    return {
      status: "VERIFIED",
      isOpenDay: false,
      openMinute: null,
      closeMinute: null,
      warning: `Closed on ${dowName}s per venue record.`,
    };
  }

  if (!openingHoursText || typeof openingHoursText !== "string") {
    return {
      status: "UNVERIFIED",
      isOpenDay: true,
      openMinute: null,
      closeMinute: null,
      warning: "Opening hours unverified — confirm hours locally before visiting.",
    };
  }

  const text = openingHoursText.trim().replace(/\s+/g, " ");
  const weekdayHours = text
    .split("|")
    .find((entry) => entry.trim().toLowerCase().startsWith(`${dowName}:`));
  const hours = weekdayHours ?? text;
  const lower = hours.toLowerCase();
  if (lower.includes("24/7") || lower.includes("24 hours") || lower.includes("open 24 hours")) {
    return {
      status: "VERIFIED",
      isOpenDay: true,
      openMinute: 0,
      closeMinute: 23 * 60 + 59,
      warning: null,
    };
  }

  // Check OSM-like "Tu-Su 09:00-17:00" or "Monday: Closed"
  if (lower.includes(`${dowName}: closed`) || lower.includes(`${dowName.slice(0, 3)}: closed`)) {
    return {
      status: "VERIFIED",
      isOpenDay: false,
      openMinute: null,
      closeMinute: null,
      warning: `Venue closed on ${dowName}.`,
    };
  }

  // Extract explicit HH:MM-HH:MM window
  const hhmmRange = hours.match(/(\d{1,2}:\d{2})\s*(am|pm)?\s*[-–—]\s*(\d{1,2}:\d{2})\s*(am|pm)?/i);
  if (hhmmRange) {
    const fromClock = (clock, meridiem) => {
      if (clock === "24:00") return 24 * 60;
      const minute = parseTimeToMinutes(clock);
      if (!meridiem || minute == null) return minute;
      return (minute % 720) + (meridiem.toLowerCase() === "pm" ? 720 : 0);
    };
    const openMinute = fromClock(hhmmRange[1], hhmmRange[2]);
    const closeMinute = fromClock(hhmmRange[3], hhmmRange[4]);
    // Check if Mo-Fr / Tu-Su excludes current day
    const dayRangeMatch = lower.match(
      /\b(mo|mon|tu|tue|we|wed|th|thu|fr|fri|sa|sat|su|sun)\s*-\s*(mo|mon|tu|tue|we|wed|th|thu|fr|fri|sa|sat|su|sun)\b/
    );
    if (dayRangeMatch) {
      const startDow = SHORT_DAYS[dayRangeMatch[1]];
      const endDow = SHORT_DAYS[dayRangeMatch[2]];
      const inRange =
        startDow <= endDow
          ? dowIdx >= startDow && dowIdx <= endDow
          : dowIdx >= startDow || dowIdx <= endDow;
      if (!inRange) {
        return {
          status: "VERIFIED",
          isOpenDay: false,
          openMinute,
          closeMinute,
          warning: `Outside listed open days (${dayRangeMatch[0]}).`,
        };
      }
    }

    if (openMinute != null && closeMinute != null && closeMinute > openMinute) {
      return { status: "VERIFIED", isOpenDay: true, openMinute, closeMinute, warning: null };
    }
  }

  return {
    status: "UNVERIFIED",
    isOpenDay: true,
    openMinute: null,
    closeMinute: null,
    warning: "Opening hours format unconfirmed — verify venue hours before arrival.",
  };
}

/**
 * Determine time slot bucket cleanly from integer minute or HH:MM.
 */
export function resolveTimeSlotFromMinute(minute) {
  if (minute < 12 * 60) return "MORNING";
  if (minute < 17 * 60) return "AFTERNOON";
  return "EVENING";
}

/**
 * Phase F: Construct non-overlapping daily timeline incorporating transit legs, meals,
 * check-in/out anchors, opening hours checks, and wake/end constraints.
 */
export function scheduleDayTimeline({
  dayNumber,
  daysCount,
  localDate,
  timezone = "Asia/Kolkata",
  stops = [],
  trip,
  travelBetween = null,
  mode = "DRIVING",
}) {
  const arrivalMin = dayNumber === 1 ? parseTimeToMinutes(trip.arrivalTime) : null;
  const departureMin = dayNumber === daysCount ? parseTimeToMinutes(trip.departureTime) : null;
  const airportTransfer = trip.transportModes?.includes("FLIGHT");
  const wakeMin = Math.max(
    parseTimeToMinutes(trip.preferredWakeTime) ?? 8 * 60 + 30,
    arrivalMin == null ? 0 : arrivalMin + (airportTransfer ? 90 : 45)
  );
  const preferredEnd =
    parseTimeToMinutes(trip.preferredEndTime) ??
    (trip.pace === "RELAXED" ? 20 * 60 + 30 : 21 * 60 + 30);
  const maxEndMin = Math.min(
    preferredEnd,
    departureMin == null ? preferredEnd : departureMin - (airportTransfer ? 150 : 60)
  );
  const restBufferMin = trip.pace === "RELAXED" ? 20 : trip.pace === "PACKED" ? 5 : 10;
  const locked = stops
    .filter((stop) => stop.isLocked)
    .map((stop) => {
      const startMinute = parseTimeToMinutes(stop.startTime) ?? 9 * 60;
      const endMinute =
        parseTimeToMinutes(stop.endTime) ?? startMinute + (stop.durationMinutes || 60);
      return { ...stop, startMinute, endMinute };
    })
    .sort((a, b) => a.startMinute - b.startMinute);
  const scheduled = [];
  const skipped = [];
  let cursor = wakeMin;
  let previousStop = null;
  let lockedIndex = 0;
  let transitUsed = 0;
  let lunchCovered = locked.some(
    (stop) => stop.activityType === "FOOD" && stop.startMinute >= 690 && stop.startMinute < 900
  );

  const destination = trip.destinationCity || (trip.destinationName || "Destination").split(",")[0];
  const isUdaipur = /^udaipur\b/i.test(destination);
  const dietaryPrefs = (trip.dietaryPrefs || [])
    .filter((pref) => pref !== "No Restrictions")
    .join(", ");
  const dietaryNote = dietaryPrefs
    ? ` Ask the kitchen about ${dietaryPrefs} options before ordering.`
    : "";

  function leg(from, to) {
    if (!from) return { distanceFromPrevKm: 0, travelTimeFromPrevMin: 0 };
    return (
      travelBetween?.(from, to) || {
        distanceFromPrevKm: to.distanceFromPrevKm || 0,
        travelTimeFromPrevMin: to.travelTimeFromPrevMin || 0,
      }
    );
  }

  function addBlock({
    title,
    description,
    activityType,
    startMinute,
    endMinute,
    estimatedCost,
    costBasis,
    locationName = destination,
  }) {
    scheduled.push({
      title,
      description,
      activityType,
      startMinute,
      endMinute,
      estimatedCost,
      costBasis,
      locationName,
      latitude: null,
      longitude: null,
      verificationStatus: "ESTIMATED",
      sourceReferences: [],
    });
  }

  function meal(startMinute, dinner = false) {
    const description = isUdaipur
      ? dinner
        ? "Choose a restaurant near your last stop or stay. A Mewari thali is a practical option for trying several local dishes in one meal."
        : "Choose a thali near the surrounding stops. Look for dal baati churma or gatte ki sabzi and allow time for a sit-down break."
      : "Choose a place close to the surrounding stops and allow time for a sit-down break.";
    addBlock({
      title: dinner ? `Dinner in ${destination}` : `Lunch in ${destination}`,
      description: description + dietaryNote,
      activityType: "FOOD",
      startMinute,
      endMinute: startMinute + (dinner ? 55 : 45),
      estimatedCost: Math.round(dailyFoodMinor(trip) * (dinner ? 0.42 : 0.38)) / 100,
      costBasis: "Group meal allowance included in the daily food budget.",
    });
  }

  function addLocked() {
    const stop = locked[lockedIndex++];
    const transfer = leg(previousStop, stop);
    transitUsed += transfer.travelTimeFromPrevMin;
    scheduled.push({ ...stop, ...transfer });
    previousStop = stop;
    cursor = Math.max(cursor, stop.endMinute + restBufferMin);
  }

  for (const stop of stops.filter((candidate) => !candidate.isLocked)) {
    const hours = evaluateOpeningHoursForDate({
      openingHoursText: stop.openingHoursText || stop.openingHours,
      weeklyClosedDays: stop.weeklyClosedDays,
      localDate,
    });
    if (!hours.isOpenDay) {
      skipped.push(`${stop.name}: closed on the planned date.`);
      continue;
    }

    const duration = Math.min(180, Math.max(30, stop.estimatedDurationMin || 75));
    let transfer = leg(previousStop, stop);
    const earliest = Math.max(stop.visitWindowStart ?? 0, hours.openMinute ?? 0);
    let start = Math.max(cursor + transfer.travelTimeFromPrevMin, earliest);
    const closing = Math.min(hours.closeMinute ?? maxEndMin, maxEndMin);
    const foodStop =
      stop.activityType === "FOOD" || /food|restaurant|cafe|catering/i.test(stop.category || "");

    while (lockedIndex < locked.length) {
      const lockedStop = locked[lockedIndex];
      const timeToLocked = leg(stop, lockedStop).travelTimeFromPrevMin;
      if (start + duration + timeToLocked + restBufferMin <= lockedStop.startMinute) break;
      addLocked();
      transfer = leg(previousStop, stop);
      start = Math.max(cursor + transfer.travelTimeFromPrevMin, earliest);
    }

    const lunchStart = Math.max(12 * 60 + 30, cursor);
    const startAfterLunch = Math.max(
      start,
      lunchStart + 45 + restBufferMin + transfer.travelTimeFromPrevMin
    );
    if (
      !lunchCovered &&
      !foodStop &&
      start + duration > 13 * 60 &&
      lunchStart <= 14 * 60 &&
      startAfterLunch + duration <= closing &&
      (!locked[lockedIndex] ||
        startAfterLunch +
          duration +
          leg(stop, locked[lockedIndex]).travelTimeFromPrevMin +
          restBufferMin <=
          locked[lockedIndex].startMinute)
    ) {
      meal(lunchStart);
      lunchCovered = true;
      start = startAfterLunch;
    }

    const available = closing - start;
    const timeToNextLocked = locked[lockedIndex]
      ? leg(stop, locked[lockedIndex]).travelTimeFromPrevMin
      : 0;
    if (
      available < Math.min(duration, 45) ||
      (trip.maxDailyTravelMinutes &&
        transitUsed + transfer.travelTimeFromPrevMin + timeToNextLocked >
          trip.maxDailyTravelMinutes)
    ) {
      skipped.push(
        `${stop.name}: opening hours, time window or daily travel limit could not fit this stop.`
      );
      continue;
    }

    const end = start + Math.min(duration, available);
    if (foodStop && start >= 690 && start < 900) lunchCovered = true;
    scheduled.push({
      ...transfer,
      candidateId: stop.candidateId || null,
      placeReferenceId: stop.placeReferenceId || null,
      placeId: stop.externalPlaceId || stop.placeId || null,
      title: stop.name || stop.title,
      description:
        stop.description ||
        `Visit ${stop.name || stop.title}. Allow time for entry and check the available visitor areas before starting.`,
      activityType: stop.activityType || (foodStop ? "FOOD" : "SIGHTSEEING"),
      locationName: stop.address || stop.locationName || destination,
      latitude: stop.latitude ?? null,
      longitude: stop.longitude ?? null,
      startMinute: start,
      endMinute: end,
      estimatedCost: stop.estimatedCost ?? 0,
      costBasis: stop.costBasis || "Admission cost unknown. Check price with the venue.",
      transportationMode: previousStop ? mode : null,
      openingHours: stop.openingHoursText || stop.openingHours || null,
      openingHoursStatus:
        stop.verificationStatus === "ESTIMATED" && hours.status === "VERIFIED"
          ? "ESTIMATED"
          : hours.status,
      verificationStatus: stop.verificationStatus || "UNVERIFIED",
      bookingUrl: stop.sourceUrl || stop.bookingUrl || null,
      sourceReferences: [stop.sourceProvider || "Places Verification"],
      notes:
        [
          hours.warning,
          stop.notes,
          previousStop && transfer.distanceFromPrevKm == null
            ? "Transfer time is an allowance. Confirm the route locally."
            : null,
        ]
          .filter(Boolean)
          .join(" ") || null,
      isLocked: false,
    });
    transitUsed += transfer.travelTimeFromPrevMin;
    cursor = end + restBufferMin;
    previousStop = stop;
  }

  while (lockedIndex < locked.length) addLocked();

  function openWindow(earliestStart, latestEnd, duration, extraBuffer = 0) {
    let start = Math.max(wakeMin, earliestStart);
    const end = Math.min(maxEndMin, latestEnd);
    for (const stop of [...scheduled].sort((a, b) => a.startMinute - b.startMinute)) {
      if (start + duration + extraBuffer <= stop.startMinute - (stop.travelTimeFromPrevMin || 0))
        break;
      if (start >= stop.endMinute + extraBuffer) continue;
      start = stop.endMinute + extraBuffer;
    }
    return start + duration <= end ? start : null;
  }

  if (!lunchCovered) {
    const lunch = openWindow(12 * 60, 15 * 60, 45);
    if (lunch != null) meal(lunch);
  }
  if (!scheduled.some((stop) => stop.activityType === "FOOD" && stop.startMinute >= 17 * 60)) {
    const dinner = openWindow(18 * 60, maxEndMin, 55);
    if (dinner != null) meal(dinner, true);
  }
  if (
    daysCount > 1 &&
    trip.includesAccommodation !== false &&
    (dayNumber === 1 || dayNumber === daysCount)
  ) {
    const arrival = dayNumber === 1;
    const time = openWindow(arrival ? 14 * 60 : wakeMin, arrival ? 18 * 60 : 11 * 60, 30, 10);
    if (time != null) {
      addBlock({
        title: arrival ? "Hotel check-in and luggage drop" : "Hotel check-out and luggage storage",
        description: arrival
          ? "Allow time for check-in or a luggage drop. Confirm your property's check-in time and transfer from the station or airport."
          : "Settle room extras and ask about luggage storage before setting off. Confirm pickup time and allow a separate buffer for your departure.",
        activityType: "ACCOMMODATION",
        startMinute: time,
        endMinute: time + 30,
        estimatedCost: 0,
        costBasis: "Included in the accommodation estimate.",
        locationName: "Your accommodation",
      });
    }
  }

  if (!scheduled.some((stop) => stop.candidateId || stop.isLocked)) {
    const time = openWindow(wakeMin, maxEndMin, 75);
    if (time != null) {
      addBlock({
        title: `Flexible exploration time in ${destination}`,
        description:
          "Ask your accommodation or the local tourism office for a nearby walk or open visitor site. Use this time for a short outing or a rest if access needs checking.",
        activityType: "RELAXATION",
        startMinute: time,
        endMinute: time + 75,
        estimatedCost: 0,
        costBasis: "Unpriced flexible time. Any admission or purchases are optional.",
      });
    }
  }

  return {
    dayNumber,
    localDate,
    timezone,
    skipped,
    activities: scheduled
      .sort((a, b) => a.startMinute - b.startMinute)
      .map((act, sortOrder) => ({
        ...act,
        localDate,
        startTime: act.isLocked ? act.startTime : formatMinutesToTime(act.startMinute),
        endTime: act.isLocked ? act.endTime : formatMinutesToTime(act.endMinute),
        durationMinutes: act.isLocked ? act.durationMinutes : act.endMinute - act.startMinute,
        timeSlot: resolveTimeSlotFromMinute(act.startMinute),
        sortOrder,
      })),
  };
}
