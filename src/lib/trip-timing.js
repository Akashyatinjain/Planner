export function getTripTimingError({
  startDate,
  endDate,
  arrivalDate,
  originDepartureTime,
  arrivalTime,
  departureTime,
  requiredReturnDate,
  requiredReturnTime,
  isRoundTrip,
}) {
  const arrivalDay = arrivalDate || startDate;
  const deadlineDay = requiredReturnDate || endDate;
  if (arrivalDay && ((startDate && arrivalDay < startDate) || (endDate && arrivalDay > endDate))) {
    return {
      field: "arrivalDate",
      message: "Arrival date must be between the trip start and departure dates.",
    };
  }
  if (
    arrivalDay === startDate &&
    originDepartureTime &&
    arrivalTime &&
    arrivalTime < originDepartureTime
  ) {
    return {
      field: "arrivalTime",
      message:
        "Arrival precedes your start time. Set the next arrival date for an overnight journey.",
    };
  }
  if (arrivalDay === endDate && arrivalTime && departureTime && departureTime <= arrivalTime) {
    return {
      field: "departureTime",
      message: "Leaving time must be later than arrival time when both occur on the same day.",
    };
  }
  if (isRoundTrip !== false && requiredReturnDate && requiredReturnDate < arrivalDay) {
    return {
      field: "requiredReturnDate",
      message: "Your return deadline cannot be before your destination arrival date.",
    };
  }
  if (
    isRoundTrip !== false &&
    requiredReturnTime &&
    (deadlineDay < arrivalDay ||
      (deadlineDay === arrivalDay && arrivalTime && requiredReturnTime <= arrivalTime))
  ) {
    return {
      field: "requiredReturnTime",
      message: "Your return deadline must be after you arrive at the destination.",
    };
  }
  return null;
}

export const JOURNEY_ANCHOR_TYPES = [
  "ORIGIN_DEPARTURE",
  "OUTBOUND_TRANSIT",
  "ARRIVAL_TRANSFER",
  "DEPARTURE_TRANSFER",
  "RETURN_TRANSIT",
  "RETURN_ARRIVAL",
  "CITY_TRANSFER",
  "PERSONAL_BLOCK",
];

export function isJourneyBlock(activity) {
  return JOURNEY_ANCHOR_TYPES.includes(activity?.anchorType);
}
