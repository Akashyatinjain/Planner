import { isJourneyBlock } from "@/lib/trip-timing";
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
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h === 24 && m === 0) return 1440;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Format integer minutes (0..1439) cleanly as "HH:MM".
 */
export function formatMinutesToTime(minutes) {
  const clamped = Math.max(0, Math.min(1440, Math.round(minutes)));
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

  const closed = { status: "VERIFIED", isOpenDay: false, openMinute: null, closeMinute: null, windows: [], warning: "Closed on the selected weekday." };
  const unknown = { status: "UNVERIFIED", isOpenDay: true, openMinute: null, closeMinute: null, windows: null, warning: "Check opening hours with the venue before visiting." };
  if (weeklyClosedDays.some((day) => {
    const label = String(day).toLowerCase().trim();
    return label === dowName || SHORT_DAYS[label] === dowIdx;
  })) return closed;
  if (typeof openingHoursText !== "string" || !openingHoursText.trim()) return unknown;

  const source = openingHoursText.trim().toLowerCase().replace(/\s+/g, " ");
  if (/^(24\/7|open 24 hours|24 hours)$/.test(source)) {
    return { status: "VERIFIED", isOpenDay: true, openMinute: 0, closeMinute: 1440, windows: [[0, 1440]], warning: null };
  }
  const entries = source.split("|").map((entry) => entry.trim());
  const weekly = entries.some((entry) => WEEKDAY_NAMES.some((name) => entry.startsWith(name + ":")));
  const shortDay = "(mo|mon|tu|tue|we|wed|th|thu|fr|fri|sa|sat|su|sun)";
  const clockRange = /(\d{1,2}(?::\d{2})?)\s*(am|pm)?\s*[-–—]\s*(\d{1,2}(?::\d{2})?)\s*(am|pm)?/gi;
  const toClock = (value, meridiem) => {
    const minute = parseTimeToMinutes(value.includes(":") ? value : value + ":00");
    if (minute == null || !meridiem) return minute;
    const hour = Number(value.split(":")[0]);
    return hour >= 1 && hour <= 12 ? minute % 720 + (meridiem === "pm" ? 720 : 0) : null;
  };
  const windows = [];
  let recognized = false;
  let matchesDay = false;
  for (const entry of weekly ? entries : source.split(";")) {
    let hours = entry.trim();
    let dayMatches = true;
    if (weekly) {
      const separator = hours.indexOf(":");
      if (separator < 0 || !WEEKDAY_NAMES.includes(hours.slice(0, separator))) continue;
      dayMatches = hours.slice(0, separator) === dowName;
      hours = hours.slice(separator + 1).trim();
    } else {
      const prefix = new RegExp("^" + shortDay + "(?:\\s*-\\s*" + shortDay + ")?\\s+").exec(hours);
      if (prefix) {
        const first = SHORT_DAYS[prefix[1]];
        const last = SHORT_DAYS[prefix[2]] ?? first;
        dayMatches = first <= last ? dowIdx >= first && dowIdx <= last : dowIdx >= first || dowIdx <= last;
        hours = hours.slice(prefix[0].length);
      }
    }
    recognized = true;
    if (!dayMatches) continue;
    matchesDay = true;
    if (hours === "closed" || hours === "off") continue;
    if (hours === "open 24 hours" || hours === "24 hours") {
      windows.push([0, 1440]);
      continue;
    }
    const ranges = [...hours.matchAll(clockRange)];
    const separators = hours.replace(clockRange, "").trim();
    if (!ranges.length || /[^,\s]/.test(separators)) return unknown;
    for (const [, start, startPeriod, end, endPeriod] of ranges) {
      // If AM/PM appears only once, the opening time can be ambiguous.
      if (Boolean(startPeriod) !== Boolean(endPeriod)) return unknown;
      const open = toClock(start, startPeriod);
      const close = toClock(end, endPeriod);
      if (open == null || close == null || close <= open) return unknown;
      windows.push([open, close]);
    }
  }
  if (!recognized || (!matchesDay && weekly)) return unknown;
  if (!windows.length) return closed;
  windows.sort(([a], [b]) => a - b);
  return { status: "VERIFIED", isOpenDay: true, openMinute: windows[0][0], closeMinute: windows.at(-1)[1], windows, warning: null };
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
  journeyPlan = null,
  cityName = null,
}) {
  const window = journeyPlan?.windows?.get(dayNumber);
  const arrivalMin = dayNumber === 1 ? parseTimeToMinutes(trip.arrivalTime) : null;
  const departureMin = dayNumber === daysCount ? parseTimeToMinutes(trip.departureTime) : null;
  const airportTransfer = trip.transportModes?.includes("FLIGHT");
  const wakeMin = window?.startMinute ?? Math.max(
    parseTimeToMinutes(trip.preferredWakeTime) ?? 8 * 60 + 30,
    dayNumber === 1 && journeyPlan?.day1AvailableStartMin != null
      ? journeyPlan.day1AvailableStartMin
      : arrivalMin == null
        ? 0
        : arrivalMin + (airportTransfer ? 90 : 45)
  );
  const preferredEnd =
    parseTimeToMinutes(trip.preferredEndTime) ??
    (trip.pace === "RELAXED" ? 20 * 60 + 30 : 21 * 60 + 30);
  const journeyCutoff =
    journeyPlan && dayNumber === journeyPlan.returnDepartDayNumber
      ? journeyPlan.lastDaySightseeingCutoffMin
      : null;
  const maxEndMin = window?.endMinute ?? Math.min(
    preferredEnd,
    journeyCutoff ?? preferredEnd,
    departureMin == null ? preferredEnd : departureMin - (airportTransfer ? 150 : 60)
  );
  const restBufferMin = trip.pace === "RELAXED" ? 20 : trip.pace === "PACKED" ? 5 : 10;

  // Merge user-locked stops, unavailable personal slots, and Door-to-Door logistics anchors for this day
  const blockedAnchors = (Array.isArray(trip.unavailableSlots) ? trip.unavailableSlots : [])
    .filter((slot) => slot.date ? String(slot.date).slice(0, 10) === localDate : !slot.dayNumber || Number(slot.dayNumber) === dayNumber)
    .map((slot, idx) => ({
      candidateId: `blocked:${dayNumber}:${idx}`,
      title: slot.label || "Unavailable / Personal Commitment",
      description: "Blocked time window per your schedule; no travel activities placed here.",
      activityType: "RELAXATION",
      anchorType: "PERSONAL_BLOCK",
      priority: "MUST_VISIT",
      startTime: slot.startTime,
      endTime: slot.endTime,
      locationName: "Personal schedule",
      isLocked: true,
      isIndoor: true,
      estimatedCost: 0,
      costBasis: "No activity cost during blocked personal hours.",
    }));

  const logisticsForDay = (journeyPlan?.dayLogistics?.get(dayNumber) || []).map((item) => ({
    ...item,
    startTime: formatMinutesToTime(item.startMinute),
    endTime: formatMinutesToTime(item.endMinute),
    durationMinutes: item.endMinute - item.startMinute,
  }));

  const combinedLockedInput = [
    ...stops.filter((stop) => stop.isLocked),
    ...blockedAnchors,
    ...logisticsForDay,
  ];

  const locked = combinedLockedInput
    .map((stop) => {
      const startMinute = stop.startMinute ?? parseTimeToMinutes(stop.startTime) ?? 9 * 60;
      const endMinute =
        stop.endMinute ?? parseTimeToMinutes(stop.endTime) ?? startMinute + (stop.durationMinutes || 60);
      return {
        ...stop,
        startMinute,
        endMinute,
        startTime: stop.startTime || formatMinutesToTime(startMinute),
        endTime: stop.endTime || formatMinutesToTime(endMinute),
        durationMinutes: stop.durationMinutes || Math.max(15, endMinute - startMinute),
      };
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

  const destination = cityName || trip.destinationCity || (trip.destinationName || "Destination").split(",")[0];
  const isUdaipur = /^udaipur\b/i.test(destination);
  const mealPrefs = trip.mealPrefs && typeof trip.mealPrefs === "object" ? trip.mealPrefs : {};
  const baseStay = journeyPlan?.baseStay || null;
  const dietaryPrefs = (trip.dietaryPrefs || [])
    .filter((pref) => pref !== "No Restrictions")
    .join(", ");
  const dietaryNote = dietaryPrefs
    ? ` Ask the kitchen about ${dietaryPrefs} options before ordering.`
    : "";

  function leg(from, to) {
    if (!from || isJourneyBlock(from) || isJourneyBlock(to)) return { distanceFromPrevKm: 0, travelTimeFromPrevMin: 0 };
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
    anchorType = null,
    priority = "RECOMMENDED",
    isIndoor = true,
    startMinute,
    endMinute,
    estimatedCost,
    costBasis,
    locationName = destination,
    address = null,
    latitude = null,
    longitude = null,
  }) {
    scheduled.push({
      title,
      description,
      activityType,
      anchorType: anchorType || activityType,
      priority,
      isIndoor,
      queueTimeMin: 0,
      bookingRequired: false,
      startMinute,
      endMinute,
      estimatedCost,
      costBasis,
      locationName,
      address: address || locationName,
      latitude,
      longitude,
      verificationStatus: "ESTIMATED",
      sourceReferences: [],
    });
  }

  function meal(startMinute, kind = "LUNCH") {
    if (kind === "BREAKFAST") {
      const included = baseStay?.breakfastIncluded;
      addBlock({
        title: `Breakfast${included ? " at Stay" : ` in ${destination}`}`,
        description:
          (included
            ? "Start the day with breakfast at your accommodation before local departures."
            : "Pick a well-rated local breakfast spot or cafe near your stay before sightseeing.") +
          dietaryNote,
        activityType: "FOOD",
        anchorType: "MEAL",
        startMinute,
        endMinute: startMinute + (mealPrefs.breakfast === "QUICK" ? 30 : 40),
        estimatedCost: included ? 0 : Math.round(dailyFoodMinor(trip) * 0.18) / 100,
        costBasis: included
          ? "Breakfast allowance included with accommodation."
          : "Morning meal allowance included in daily food budget.",
        locationName: baseStay?.name || destination,
        address: baseStay?.address || destination,
        latitude: baseStay?.latitude ?? null,
        longitude: baseStay?.longitude ?? null,
      });
      return;
    }
    if (kind === "SNACKS") {
      addBlock({
        title: `Evening Tea & Snacks in ${destination}`,
        description:
          "Unwind with local tea/coffee or regional street snacks between afternoon and evening highlights." +
          dietaryNote,
        activityType: "FOOD",
        anchorType: "MEAL",
        startMinute,
        endMinute: startMinute + 30,
        estimatedCost: Math.round(dailyFoodMinor(trip) * 0.1) / 100,
        costBasis: "Light refreshment allowance included in daily food budget.",
      });
      return;
    }
    const dinner = kind === "DINNER";
    const description = isUdaipur
      ? dinner
        ? "Choose a restaurant near your last stop or stay. A Mewari thali is a practical option for trying several local dishes in one meal."
        : "Choose a thali near the surrounding stops. Look for dal baati churma or gatte ki sabzi and allow time for a sit-down break."
      : "Choose a place close to the surrounding stops and allow time for a sit-down break.";
    addBlock({
      title: dinner ? `Dinner in ${destination}` : `Lunch in ${destination}`,
      description: description + dietaryNote,
      activityType: "FOOD",
      anchorType: "MEAL",
      startMinute,
      endMinute: startMinute + (dinner ? (mealPrefs.dinner === "QUICK" ? 40 : 55) : mealPrefs.lunch === "SITDOWN" ? 55 : 45),
      estimatedCost: Math.round(dailyFoodMinor(trip) * (dinner ? 0.38 : 0.32)) / 100,
      costBasis: "Group meal allowance included in the daily food budget.",
    });
  }

  function addLocked() {
    const stop = locked[lockedIndex++];
    const transfer = leg(previousStop, stop);
    transitUsed += transfer.travelTimeFromPrevMin;
    scheduled.push({ ...stop, ...transfer });
    if (!isJourneyBlock(stop)) previousStop = stop;
    cursor = Math.max(cursor, stop.endMinute + (isJourneyBlock(stop) ? 0 : restBufferMin));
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
    const queue = Math.max(0, stop.queueTimeMin || 0);
    const earliest = stop.visitWindowStart ?? 0;
    const foodStop = stop.activityType === "FOOD" || /food|restaurant|cafe|catering/i.test(stop.category || "");
    const lunchDuration = mealPrefs.lunch === "SITDOWN" ? 55 : 45;
    let plannedVisit = null;
    let pausedForLunch = null;
    const checkpoint = { cursor, lockedIndex, previousStop, transitUsed, count: scheduled.length };

    do {
      const next = locked[lockedIndex];
      const transfer = leg(previousStop, stop);
      const transferToNext = next ? leg(stop, next).travelTimeFromPrevMin : 0;
      const closing = Math.min(maxEndMin, stop.visitWindowEnd ?? maxEndMin,
        next ? next.startMinute - transferToNext - restBufferMin : maxEndMin);
      const findSlot = (ready) => {
        for (const [open, close] of hours.windows || [[0, maxEndMin]]) {
          const start = Math.max(ready + transfer.travelTimeFromPrevMin, earliest, open);
          const end = start + duration + queue;
          if (end <= Math.min(closing, close)) return { start, end, transfer };
        }
        return null;
      };

      plannedVisit = findSlot(cursor);
      if (plannedVisit && !lunchCovered && mealPrefs.lunch !== "SKIP" && !foodStop &&
        plannedVisit.end > 13 * 60 && cursor <= 14 * 60) {
        const lunchStart = Math.max(750, cursor);
        const afterLunch = findSlot(lunchStart + lunchDuration + restBufferMin);
        if (afterLunch) {
          plannedVisit = afterLunch;
          pausedForLunch = lunchStart;
        }
      }
      if (plannedVisit || !next || next.startMinute >= maxEndMin) break;
      addLocked();
    } while (true);

    if (!plannedVisit || (trip.maxDailyTravelMinutes &&
      transitUsed + plannedVisit.transfer.travelTimeFromPrevMin +
        (locked[lockedIndex] ? leg(stop, locked[lockedIndex]).travelTimeFromPrevMin : 0) > trip.maxDailyTravelMinutes)) {
      ({ cursor, lockedIndex, previousStop, transitUsed } = checkpoint);
      scheduled.length = checkpoint.count;
      skipped.push(`${stop.name}: opening hours, time window or daily travel limit could not fit this stop.`);
      continue;
    }

    if (pausedForLunch != null) {
      meal(pausedForLunch, "LUNCH");
      lunchCovered = true;
    }
    const { start, end, transfer } = plannedVisit;
    if (foodStop && start >= 690 && start < 900) lunchCovered = true;
    const stopLat = stop.latitude ?? null;
    const stopLng = stop.longitude ?? null;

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
      anchorType: stop.anchorType || (foodStop ? "FOOD" : "SIGHTSEEING"),
      priority: stop.priority || (stop.isMustVisit ? "MUST_VISIT" : "RECOMMENDED"),
      queueTimeMin: stop.queueTimeMin ?? 0,
      bookingRequired: Boolean(stop.bookingRequired),
      isIndoor: Boolean(stop.isIndoor),
      alternatives: Array.isArray(stop.alternatives) ? stop.alternatives : [],
      travelCostMinor: stop.travelCostMinor ?? 0,
      locationName: stop.address || stop.locationName || destination,
      address: stop.address || stop.locationName || destination,
      latitude: stopLat,
      longitude: stopLng,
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
          stop.queueTimeMin ? `Estimated queue/entry buffer: ~${stop.queueTimeMin} min.` : null,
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

  if (
    mealPrefs.breakfast !== "SKIP" &&
    wakeMin < 10 * 60 + 15 &&
    !scheduled.some((stop) => stop.activityType === "FOOD" && stop.startMinute < 11 * 60)
  ) {
    const breakfastDur = mealPrefs.breakfast === "QUICK" ? 30 : 40;
    const breakfast = openWindow(wakeMin, 10 * 60 + 30, breakfastDur);
    if (breakfast != null) meal(breakfast, "BREAKFAST");
  }
  if (!lunchCovered && mealPrefs.lunch !== "SKIP") {
    const lunch = openWindow(12 * 60, 15 * 60, mealPrefs.lunch === "SITDOWN" ? 55 : 45);
    if (lunch != null) meal(lunch, "LUNCH");
  }
  if (
    mealPrefs.snacks !== "SKIP" &&
    maxEndMin >= 18 * 60 &&
    !scheduled.some((stop) => stop.activityType === "FOOD" && stop.startMinute >= 15 * 60 + 30 && stop.startMinute < 18 * 60)
  ) {
    const snacks = openWindow(16 * 60, 17 * 60 + 45, 30);
    if (snacks != null) meal(snacks, "SNACKS");
  }
  if (
    mealPrefs.dinner !== "SKIP" &&
    maxEndMin >= 18 * 60 + 30 &&
    !scheduled.some((stop) => stop.activityType === "FOOD" && stop.startMinute >= 17 * 60 + 30)
  ) {
    const dinner = openWindow(18 * 60, maxEndMin, mealPrefs.dinner === "QUICK" ? 40 : 55);
    if (dinner != null) meal(dinner, "DINNER");
  }
  if (
    daysCount > 1 &&
    trip.includesAccommodation !== false &&
    (journeyPlan ? Boolean(baseStay) : true) &&
    (dayNumber === (journeyPlan?.arrivalDayNumber ?? 1) || dayNumber === (journeyPlan?.returnDepartDayNumber ?? daysCount))
  ) {
    const arrival = dayNumber === (journeyPlan?.arrivalDayNumber ?? 1);
    const time = openWindow(
      arrival ? parseTimeToMinutes(baseStay?.checkInTime) ?? 14 * 60 : wakeMin,
      arrival ? Math.min(maxEndMin, 21 * 60) : Math.min(maxEndMin, 11 * 60 + 30),
      30,
      10
    );
    if (time != null) {
      addBlock({
        title: arrival ? "Accommodation check-in allowance" : "Accommodation check-out allowance",
        description: arrival
          ? "Confirm check-in time and luggage options with your accommodation."
          : "Confirm check-out time and arrange luggage storage if needed.",
        activityType: "ACCOMMODATION",
        anchorType: arrival ? "CHECK_IN" : "CHECK_OUT",
        priority: "MUST_VISIT",
        isIndoor: true,
        startMinute: time,
        endMinute: time + 30,
        estimatedCost: 0,
        costBasis: "Included in the accommodation estimate.",
        locationName: baseStay?.name || "Your accommodation",
        address: baseStay?.address || destination,
        latitude: baseStay?.latitude ?? null,
        longitude: baseStay?.longitude ?? null,
      });
    }
  }

  if (
    mealPrefs.includeRestBreak !== false &&
    trip.pace !== "PACKED" &&
    daysCount >= 2 &&
    !scheduled.some((s) => s.activityType === "RELAXATION")
  ) {
    const restStart = openWindow(14 * 60 + 30, 16 * 60 + 30, 30, 10);
    if (restStart != null) {
      addBlock({
        title: "Midday rest & hydration break",
        description:
          "Short recharge break at your accommodation or shaded cafe to beat peak afternoon heat/crowds.",
        activityType: "RELAXATION",
        anchorType: "REST",
        priority: "OPTIONAL",
        isIndoor: true,
        startMinute: restStart,
        endMinute: restStart + 30,
        estimatedCost: 0,
        costBasis: "Built-in human recovery buffer.",
        locationName: baseStay?.name || destination,
        address: baseStay?.address || destination,
      });
    }
  }

  if (!scheduled.some((stop) => stop.candidateId || stop.isLocked)) {
    const time = openWindow(wakeMin, maxEndMin, Math.min(75, Math.max(30, maxEndMin - wakeMin)));
    if (time != null) {
      addBlock({
        title: `Flexible exploration time in ${destination}`,
        description:
          "Ask your accommodation or the local tourism office for a nearby walk or open visitor site. Use this time for a short outing or a rest if access needs checking.",
        activityType: "RELAXATION",
        anchorType: "REST",
        startMinute: time,
        endMinute: time + Math.min(75, Math.max(30, maxEndMin - wakeMin)),
        estimatedCost: 0,
        costBasis: "Unpriced flexible time. Any admission or purchases are optional.",
      });
    }
  }

  return {
    dayNumber,
    localDate,
    timezone,
    window,
    dayType:
      window?.dayType ?? (dayNumber === 1
        ? "ARRIVAL"
        : dayNumber === daysCount
          ? "DEPARTURE"
          : journeyPlan && dayNumber === journeyPlan.returnDepartDayNumber
            ? "DEPARTURE"
            : "EXPLORE"),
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
