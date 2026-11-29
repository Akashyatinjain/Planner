const WEEKDAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const SHORT_DAYS = { mo: 1, mon: 1, tu: 2, tue: 2, we: 3, wed: 3, th: 4, thu: 4, fr: 5, fri: 5, sa: 6, sat: 6, su: 0, sun: 0 };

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
export function evaluateOpeningHoursForDate({ openingHoursText, weeklyClosedDays = [], localDate }) {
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

  const lower = openingHoursText.toLowerCase();
  if (lower.includes("24/7") || lower.includes("24 hours") || lower.includes("open 24 hours")) {
    return { status: "VERIFIED", isOpenDay: true, openMinute: 0, closeMinute: 23 * 60 + 59, warning: null };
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
  const hhmmRange = openingHoursText.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
  if (hhmmRange) {
    const openMinute = parseTimeToMinutes(hhmmRange[1]);
    const closeMinute = parseTimeToMinutes(hhmmRange[2]);
    // Check if Mo-Fr / Tu-Su excludes current day
    const dayRangeMatch = lower.match(/\b(mo|mon|tu|tue|we|wed|th|thu|fr|fri|sa|sat|su|sun)\s*-\s*(mo|mon|tu|tue|we|wed|th|thu|fr|fri|sa|sat|su|sun)\b/);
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

    return { status: "VERIFIED", isOpenDay: true, openMinute, closeMinute, warning: null };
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
}) {
  const wakeMin = parseTimeToMinutes(trip.preferredWakeTime) ?? 8 * 60 + 30;
  const maxEndMin =
    parseTimeToMinutes(trip.preferredEndTime) ?? (trip.pace === "RELAXED" ? 20 * 60 + 30 : 21 * 60 + 30);

  const restBufferMin = trip.pace === "RELAXED" ? 20 : trip.pace === "PACKED" ? 5 : 15;
  const scheduled = [];
  let cursor = wakeMin;

  // Preserve locked stops verbatim in their windows and place unlocked stops cleanly around them
  const locked = stops
    .filter((s) => s.isLocked)
    .sort((a, b) => (parseTimeToMinutes(a.startTime) ?? 0) - (parseTimeToMinutes(b.startTime) ?? 0));
  const unlocked = stops.filter((s) => !s.isLocked);

  let lunchInserted = false;
  let checkinInserted = false;

  const destinationShort =
    trip.destinationCity || (trip.destinationName || "Destination").split(",")[0];
  const isStrictVegOrJain = (trip.dietaryPrefs || []).some((d) =>
    /veg|jain/i.test(String(d))
  );

  for (let i = 0; i < unlocked.length; i++) {
    const stop = unlocked[i];
    const transitMin = scheduled.length > 0 ? Math.max(0, stop.travelTimeFromPrevMin || 0) : 0;
    cursor += transitMin;

    // Auto-insert lunch anchor cleanly between 12:30 and 14:15 when not already covered by a food stop
    if (!lunchInserted && cursor >= 12 * 60 + 15 && cursor <= 14 * 60 + 15 && !/food|dining|restaurant|cafe/i.test(stop.category || "")) {
      const lunchStart = Math.max(cursor, 12 * 60 + 45);
      const lunchEnd = lunchStart + 60;
      if (lunchEnd <= maxEndMin) {
        scheduled.push({
          title: isStrictVegOrJain
            ? `${destinationShort} Vegetarian / Jain Lunch`
            : `Lunch in ${destinationShort}`,
          description: isStrictVegOrJain
            ? "Mid-day meal break filtered for vegetarian/Jain-friendly dining options."
            : "Scheduled mid-day lunch and rest break.",
          activityType: "FOOD",
          placeReferenceId: null,
          placeId: null,
          locationName: stop.address || trip.destinationName,
          latitude: stop.latitude ?? trip.destinationLat,
          longitude: stop.longitude ?? trip.destinationLng,
          localDate,
          startMinute: lunchStart,
          endMinute: lunchEnd,
          startTime: formatMinutesToTime(lunchStart),
          endTime: formatMinutesToTime(lunchEnd),
          durationMinutes: 60,
          estimatedCost: trip.travelStyle === "LUXURY" ? 1200 : trip.travelStyle === "BUDGET" ? 300 : 600,
          costBasis: "Estimated per-meal budget allowance",
          transportationMode: stop.transportationMode || "WALKING",
          distanceFromPrevKm: 0,
          travelTimeFromPrevMin: 0,
          openingHours: null,
          openingHoursStatus: "UNVERIFIED",
          verificationStatus: "ESTIMATED",
          sourceReferences: ["Deterministic Meal Scheduler"],
          timeSlot: resolveTimeSlotFromMinute(lunchStart),
          isLocked: false,
        });
        cursor = lunchEnd + restBufferMin;
        lunchInserted = true;
      }
    }

    // Day 1 afternoon hotel check-in marker when accommodation is included
    if (
      dayNumber === 1 &&
      !checkinInserted &&
      trip.includesAccommodation !== false &&
      cursor >= 13 * 60 + 30
    ) {
      const ciStart = cursor;
      const ciEnd = ciStart + 45;
      if (ciEnd <= maxEndMin) {
        scheduled.push({
          title: `Hotel Check-in & Freshen Up (${destinationShort})`,
          description: "Drop luggage, confirm room allocation, and rest briefly.",
          activityType: "ACCOMMODATION",
          placeReferenceId: null,
          placeId: null,
          locationName: trip.destinationName,
          latitude: trip.destinationLat,
          longitude: trip.destinationLng,
          localDate,
          startMinute: ciStart,
          endMinute: ciEnd,
          startTime: formatMinutesToTime(ciStart),
          endTime: formatMinutesToTime(ciEnd),
          durationMinutes: 45,
          estimatedCost: 0,
          costBasis: "Included in accommodation allocation",
          transportationMode: "DRIVING",
          distanceFromPrevKm: 0,
          travelTimeFromPrevMin: 10,
          openingHours: "Check-in 14:00+",
          openingHoursStatus: "ESTIMATED",
          verificationStatus: "ESTIMATED",
          sourceReferences: ["Accommodation Check-In Anchor"],
          timeSlot: resolveTimeSlotFromMinute(ciStart),
          isLocked: false,
        });
        cursor = ciEnd + 15;
        checkinInserted = true;
      }
    }

    const hoursEval = evaluateOpeningHoursForDate({
      openingHoursText: stop.openingHoursText || stop.openingHours,
      weeklyClosedDays: stop.weeklyClosedDays,
      localDate,
    });

    if (hoursEval.openMinute != null && cursor < hoursEval.openMinute) {
      cursor = hoursEval.openMinute;
    }

    // Skip/avoid overlaps with locked events
    for (const l of locked) {
      const ls = parseTimeToMinutes(l.startTime) ?? 0;
      const le = parseTimeToMinutes(l.endTime) ?? ls + (l.durationMinutes || 60);
      if (cursor >= ls && cursor < le) {
        cursor = le + restBufferMin;
      }
    }

    const durationMin = Math.min(180, Math.max(45, stop.estimatedDurationMin || 75));
    let startMinute = cursor;
    let endMinute = startMinute + durationMin;

    // Respect verified closing window
    if (hoursEval.closeMinute != null && endMinute > hoursEval.closeMinute) {
      endMinute = hoursEval.closeMinute;
      startMinute = Math.max(cursor, endMinute - 45);
    }

    if (startMinute >= maxEndMin || endMinute > maxEndMin + 30) {
      break;
    }

    const warnings = [];
    if (hoursEval.warning) warnings.push(hoursEval.warning);

    scheduled.push({
      candidateId: stop.candidateId || null,
      placeReferenceId: stop.placeReferenceId || null,
      placeId: stop.externalPlaceId || stop.placeId || null,
      title: stop.name || stop.title,
      description: stop.description || `Explore ${stop.name || stop.title} in ${destinationShort}.`,
      activityType: stop.activityType || (/food|restaurant|cafe/i.test(stop.category || "") ? "FOOD" : "SIGHTSEEING"),
      locationName: stop.address || stop.locationName || trip.destinationName,
      latitude: stop.latitude ?? trip.destinationLat,
      longitude: stop.longitude ?? trip.destinationLng,
      localDate,
      startMinute,
      endMinute,
      startTime: formatMinutesToTime(startMinute),
      endTime: formatMinutesToTime(endMinute),
      durationMinutes: Math.max(30, endMinute - startMinute),
      estimatedCost: stop.estimatedCost ?? 0,
      costBasis: stop.costBasis || "Estimated activity allowance",
      transportationMode: stop.transportationMode || "DRIVING",
      distanceFromPrevKm: scheduled.length > 0 ? stop.distanceFromPrevKm || 0 : 0,
      travelTimeFromPrevMin: scheduled.length > 0 ? transitMin : 0,
      openingHours: stop.openingHoursText || stop.openingHours || null,
      openingHoursStatus: hoursEval.status,
      verificationStatus: stop.verificationStatus || "UNVERIFIED",
      bookingUrl: stop.sourceUrl || stop.bookingUrl || null,
      sourceReferences: [stop.sourceProvider || "Places Verification"],
      timeSlot: resolveTimeSlotFromMinute(startMinute),
      notes: warnings.length ? warnings.join(" ") : stop.notes || null,
      isLocked: false,
    });

    cursor = endMinute + restBufferMin;
  }

  // Re-insert locked stops cleanly in timeline order
  const combined = [
    ...locked.map((l) => {
      const startMinute = parseTimeToMinutes(l.startTime) ?? 9 * 60;
      const endMinute = parseTimeToMinutes(l.endTime) ?? startMinute + (l.durationMinutes || 60);
      return {
        ...l,
        localDate,
        startMinute,
        endMinute,
      };
    }),
    ...scheduled,
  ].sort((a, b) => (a.startMinute ?? 0) - (b.startMinute ?? 0));

  // Optional final-day checkout reminder when dayNumber === daysCount and stays included
  if (dayNumber === daysCount && trip.includesAccommodation !== false && combined.length > 0) {
    const first = combined[0];
    if ((first.startMinute ?? 9 * 60) >= 9 * 60) {
      combined.unshift({
        title: `Hotel Check-out & Departure Prep`,
        description: "Settle stay extras and prepare luggage for onward departure.",
        activityType: "ACCOMMODATION",
        placeReferenceId: null,
        placeId: null,
        locationName: trip.destinationName,
        latitude: trip.destinationLat,
        longitude: trip.destinationLng,
        localDate,
        startMinute: 8 * 60,
        endMinute: 8 * 60 + 40,
        startTime: "08:00",
        endTime: "08:40",
        durationMinutes: 40,
        estimatedCost: 0,
        costBasis: "Included in stay booking",
        transportationMode: "WALKING",
        distanceFromPrevKm: 0,
        travelTimeFromPrevMin: 0,
        openingHours: "Check-out by 10:00",
        openingHoursStatus: "ESTIMATED",
        verificationStatus: "ESTIMATED",
        sourceReferences: ["Accommodation Check-Out Anchor"],
        timeSlot: "MORNING",
        isLocked: false,
      });
    }
  }

  return {
    dayNumber,
    localDate,
    timezone,
    activities: combined.map((act, idx) => ({ ...act, sortOrder: idx })),
  };
}
