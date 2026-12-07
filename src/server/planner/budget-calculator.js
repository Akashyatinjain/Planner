import { MAX_ITINERARY_DAYS } from "@/lib/constants";
import { majorToMinor } from "@/server/repositories/base";
import { isActivityCostUnknown } from "@/lib/money";

const DAILY_FOOD_PER_PERSON_INR = {
  BUDGET: 750,
  STANDARD: 1500,
  LUXURY: 3800,
};

const DAILY_STAY_NIGHT_INR = {
  BUDGET: 1500,
  STANDARD: 3800,
  LUXURY: 10500,
};

const FX_TO_INR = {
  INR: 1,
  USD: 84,
  EUR: 91,
  GBP: 106,
  JPY: 0.55,
  AED: 22.9,
  AUD: 55,
  SGD: 62.5,
  THB: 2.45,
};

export function convertInrToTripMinor(amountInr, currency = "INR") {
  const rate = FX_TO_INR[currency] || 1;
  const major = amountInr / rate;
  return majorToMinor(major);
}

export function dailyFoodMinor(trip) {
  const adults = Math.max(1, Number(trip.adultsCount || 1));
  const children = Math.max(0, Number(trip.childrenCount || 0));
  return Math.round(
    convertInrToTripMinor(DAILY_FOOD_PER_PERSON_INR[trip.travelStyle] || 1500, trip.currency) *
      (adults + children * 0.65)
  );
}

function convertMinor(amount, from, to) {
  if (!from || from === to) return Number(amount || 0);
  return convertInrToTripMinor((Number(amount || 0) / 100) * (FX_TO_INR[from] || 1), to);
}

/**
 * Phase G: Pure integer minor-unit deterministic trip budget engine.
 * Calculates accommodation (nights * rooms), separated outbound/local/return transport,
 * meals, attraction tickets, taxes/fees, emergency reserve, per-person shares, and shortfalls.
 */
export function calculateDeterministicTripBudget({
  trip,
  days = [],
  stays = trip.aiMetadata?.pricingInputs?.stays,
  transport = trip.aiMetadata?.pricingInputs?.transport,
  accommodations = trip.accommodations || [],
  transportSegments = trip.transportSegments || [],
  destinationNights = trip.aiMetadata?.pricingInputs?.destinationNights,
}) {
  const currency = trip.currency || "INR";
  const adults = Math.max(1, Number(trip.adultsCount || 1));
  const children = Math.max(0, Number(trip.childrenCount || 0));
  const totalTravellers = adults + children;
  const daysCount = Math.max(1, Number(trip.durationDays || days.length || 1));
  const nights = destinationNights ?? Math.max(0, daysCount - 1);
  const roomsRequired = Math.max(1, Math.ceil(totalTravellers / 2));
  const style = trip.travelStyle || "STANDARD";
  const recordedStays = accommodations.filter(
    (stay) => stay.isConfirmed || stay.sourceProvider === "MANUAL"
  );

  // 1. Accommodation (shared rooms)
  let accommodationMinor = 0;
  if (trip.includesAccommodation !== false && (recordedStays.length > 0 || nights > 0)) {
    const matchedStayTier = stays?.results?.find((s) => s.tier === style);
    const nightlyMinor =
      matchedStayTier?.estimatedNightlyRate > 0
        ? convertMinor(majorToMinor(matchedStayTier.estimatedNightlyRate), stays.currency, currency)
        : convertInrToTripMinor(DAILY_STAY_NIGHT_INR[style] || 3800, currency);
    accommodationMinor = recordedStays.length
      ? recordedStays.reduce(
          (sum, stay) => sum + convertMinor(stay.totalCostMinor, stay.currency, currency),
          0
        )
      : nightlyMinor * nights * roomsRequired;
  }

  // 2. Transportation (separated Outbound + Local + Return)
  let outboundMinor = 0;
  let localTransportMinor = 0;
  let returnMinor = 0;

  const intercityOptions = (transport?.options || []).filter(
    (option) =>
      option.estimatedFarePerPersonInr > 0 || option.mode === "CAR" || option.mode === "MOTORCYCLE"
  );
  const preferredTransit = (trip.transportModes || []).find((mode) =>
    /^(TRAIN|BUS|FLIGHT|CAR|MOTORCYCLE|METRO|AUTO|TAXI|FERRY|SHARED_TRANSPORT)$/.test(mode)
  );
  const matchedOption =
    intercityOptions.find((option) => option.mode === preferredTransit) ||
    (!preferredTransit
      ? intercityOptions.find((option) => option.mode === "TRAIN") ||
        intercityOptions.find((option) => option.isPerPerson)
      : null);
  const savedFareMinor = (legType) => {
    const segments = transportSegments.filter(
      (segment) => (segment.legType === legType || segment.direction === legType) &&
        (segment.sourceProvider !== "ESTIMATE" || Number(segment.estimatedFareMinor) > 0)
    );
    if (!segments.length) return null;
    return segments.reduce(
      (sum, segment) =>
        sum +
        convertMinor(segment.estimatedFareMinor, segment.currency, currency) *
          (segment.isPerPerson ? totalTravellers : 1),
      0
    );
  };
  const origin = trip.originName?.split(",")[0].trim().toLowerCase();
  const destination = trip.destinationName?.split(",")[0].trim().toLowerCase();
  const localOnly = origin && origin === destination;
  if (trip.includesTransport) {
    const vehicleFare =
      matchedOption?.isPerPerson === false ? matchedOption.estimatedFarePerGroupInr : null;
    const baseFare = localOnly
      ? 0
      : vehicleFare ||
        matchedOption?.estimatedFarePerPersonInr ||
        { TRAIN: 1100, BUS: 1200, FLIGHT: 4500, CAR: 4000, MOTORCYCLE: 1800 }[preferredTransit] ||
        2200;
    const fareUnits = vehicleFare
      ? 1
      : preferredTransit === "CAR"
        ? Math.ceil(totalTravellers / 4)
        : preferredTransit === "MOTORCYCLE"
          ? Math.ceil(totalTravellers / 2)
          : totalTravellers;
    const defaultFare = convertInrToTripMinor(baseFare, currency) * fareUnits;
    outboundMinor = savedFareMinor("OUTBOUND") ?? defaultFare;
    returnMinor = trip.isRoundTrip !== false ? (savedFareMinor("RETURN") ?? defaultFare) : 0;
  }

  const walkingOnly = trip.transportModes?.length === 1 && trip.transportModes[0] === "WALKING";
  const dailyConnectorMinor = walkingOnly
    ? 0
    : convertInrToTripMinor(style === "LUXURY" ? 550 : 250, currency);
  const mealAllowance = dailyFoodMinor(trip);
  let unknownCostItems = 0;
  const daysByNumber = new Map(days.map((day, index) => [day.dayNumber ?? index + 1, day]));
  const dayNumbers = new Set([
    ...Array.from({ length: Math.min(daysCount, MAX_ITINERARY_DAYS) }, (_, index) => index + 1),
    ...[...daysByNumber.keys()].filter((dayNumber) => dayNumber > MAX_ITINERARY_DAYS && dayNumber <= daysCount),
  ]);
  const dailyCosts = [...dayNumbers].sort((a, b) => a - b).map((dayNumber) => {
    const day = daysByNumber.get(dayNumber);
    let scheduledFoodMinor = 0;
    let activitiesMinor = 0;
    const transfers = [];
    for (const act of day?.activities || []) {
      const costMinor = majorToMinor(act.estimatedCost);
      if (act.activityType === "FOOD") scheduledFoodMinor += costMinor;
      else if (act.activityType !== "ACCOMMODATION" && act.activityType !== "TRANSPORTATION")
        activitiesMinor += costMinor;
      if (isActivityCostUnknown(act)) {
        unknownCostItems += 1;
      }
      if (!act.travelTimeFromPrevMin || !act.transportationMode) continue;
      const distance = Number(act.distanceFromPrevKm ?? 3);
      const mode = act.transportationMode;
      const fareInr =
        mode === "WALKING" || mode === "CYCLING"
          ? 0
          : mode === "TRANSIT" || mode === "PUBLIC_TRANSPORT" || mode === "METRO"
            ? Math.max(15, Math.ceil(distance * 4)) * totalTravellers
            : mode === "AUTO" || mode === "SHARED_TRANSPORT"
              ? Math.max(35, Math.ceil(25 + distance * 14)) * Math.ceil(totalTravellers / 3)
              : Math.max(70, Math.ceil(45 + distance * 24)) * Math.ceil(totalTravellers / 4);
      transfers.push({
        activityId: act.id ?? null,
        title: act.title,
        fareMinor: convertInrToTripMinor(fareInr, currency),
      });
    }
    const localMinor = dailyConnectorMinor + transfers.reduce((sum, leg) => sum + leg.fareMinor, 0);
    const foodMinor = Math.max(mealAllowance, scheduledFoodMinor);
    return {
      dayNumber,
      foodMinor,
      scheduledFoodMinor,
      activitiesMinor,
      localTransportMinor: localMinor,
      transfers,
      totalMinor: foodMinor + activitiesMinor + localMinor,
    };
  });
  const remainingDays = daysCount - dailyCosts.length;
  const foodMinor = dailyCosts.reduce((sum, day) => sum + day.foodMinor, remainingDays * mealAllowance);
  const activitiesMinor = dailyCosts.reduce((sum, day) => sum + day.activitiesMinor, 0);
  localTransportMinor = Math.max(
    savedFareMinor("LOCAL") || 0,
    dailyCosts.reduce((sum, day) => sum + day.localTransportMinor, remainingDays * dailyConnectorMinor)
  );
  const transportationMinor = outboundMinor + localTransportMinor + returnMinor;

  // 5. Subtotal + Taxes/Fees (5%) + Emergency Reserve (configurable, default 10%)
  const subtotalMinor = accommodationMinor + transportationMinor + foodMinor + activitiesMinor;
  const taxesAndFeesMinor = Math.round(subtotalMinor * 0.05);
  const emergencyReservePct = 10;
  const emergencyMinor = Math.round((subtotalMinor * emergencyReservePct) / 100);

  const estimatedTotalMinor = subtotalMinor + taxesAndFeesMinor + emergencyMinor;
  const plannedBudgetMinor =
    Number(trip.totalBudgetMinor || 0) || majorToMinor(trip.totalBudget || 0);

  const perPersonMinor = Math.round(estimatedTotalMinor / Math.max(1, totalTravellers));
  const dailyAverageMinor = Math.round(estimatedTotalMinor / daysCount);
  const remainingMinor = plannedBudgetMinor - estimatedTotalMinor;
  const shortfallMinor = remainingMinor < 0 ? Math.abs(remainingMinor) : 0;

  return {
    currency,
    nights,
    roomsRequired,
    accommodationUsesSavedStays: recordedStays.length > 0,
    totalTravellers,
    plannedBudgetMinor,
    estimatedTotalMinor,
    perPersonMinor,
    dailyAverageMinor,
    remainingMinor,
    shortfallMinor,
    isWithinBudget: remainingMinor >= 0,
    hasUnknownCosts: unknownCostItems > 0,
    unknownCostItemsCount: unknownCostItems,
    emergencyReservePct,
    dailyCosts,
    intercityMode: matchedOption?.mode || preferredTransit || null,
    includesIntercity: Boolean(trip.includesTransport && !localOnly),
    intercityIsApproximate: Boolean(
      trip.includesTransport &&
      !localOnly &&
      transportSegments.every((segment) => segment.legType === "LOCAL" || segment.direction === "LOCAL") &&
      (!matchedOption || transport?.usesFallbackDistance)
    ),
    breakdownMinor: {
      accommodation: accommodationMinor,
      outboundTransport: outboundMinor,
      localTransport: localTransportMinor,
      returnTransport: returnMinor,
      transportation: transportationMinor,
      food: foodMinor,
      activities: activitiesMinor,
      taxesAndFees: taxesAndFeesMinor,
      emergency: emergencyMinor,
    },
    fxSnapshot: {
      baseCurrency: "INR",
      quoteCurrency: currency,
      rateToInr: FX_TO_INR[currency] || 1,
      source: "PLANNING_ESTIMATE",
      rateTimestamp: null,
    },
    disclaimer:
      unknownCostItems > 0
        ? `Planning estimates. ${unknownCostItems} scheduled stops still have unknown prices.`
        : "Planning estimates. Check current fares, room rates and admission before booking.",
  };
}
