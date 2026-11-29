import { majorToMinor } from "@/server/repositories/base";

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

function convertInrToTripMinor(amountInr, currency = "INR") {
  const rate = FX_TO_INR[currency] || 1;
  const major = amountInr / rate;
  return majorToMinor(major);
}

/**
 * Phase G: Pure integer minor-unit deterministic trip budget engine.
 * Calculates accommodation (nights * rooms), separated outbound/local/return transport,
 * meals, attraction tickets, taxes/fees, emergency reserve, per-person shares, and shortfalls.
 */
export function calculateDeterministicTripBudget({
  trip,
  days = [],
  stays = null,
  transport = null,
}) {
  const currency = trip.currency || "INR";
  const adults = Math.max(1, Number(trip.adultsCount || 1));
  const children = Math.max(0, Number(trip.childrenCount || 0));
  const totalTravellers = adults + children;
  const daysCount = Math.max(1, Number(trip.durationDays || days.length || 1));
  const nights = Math.max(0, daysCount - 1);
  const roomsRequired = Math.max(1, Math.ceil(adults / 2));
  const style = trip.travelStyle || "STANDARD";

  // 1. Accommodation (shared rooms)
  let accommodationMinor = 0;
  if (trip.includesAccommodation !== false && nights > 0) {
    const matchedStayTier = stays?.results?.find((s) => s.tier === style);
    const nightlyMinor = matchedStayTier
      ? majorToMinor(matchedStayTier.estimatedNightlyRate)
      : convertInrToTripMinor(DAILY_STAY_NIGHT_INR[style] || 3800, currency);
    accommodationMinor = nightlyMinor * nights * roomsRequired;
  }

  // 2. Transportation (separated Outbound + Local + Return)
  let outboundMinor = 0;
  let localTransportMinor = 0;
  let returnMinor = 0;

  const preferredTransit = (trip.transportModes || [])[0] || "TRAIN";
  if (trip.includesTransport) {
    const matchedOption =
      transport?.options?.find((o) => o.mode === preferredTransit) ||
      transport?.options?.[0];
    const perPersonOneWayInr = matchedOption?.estimatedFarePerPersonInr || 2200;
    outboundMinor =
      convertInrToTripMinor(perPersonOneWayInr, currency) * totalTravellers;
    returnMinor = trip.isRoundTrip !== false ? outboundMinor : 0;
  }

  const dailyLocalGroupInr = style === "LUXURY" ? 2800 : style === "BUDGET" ? 650 : 1200;
  localTransportMinor = convertInrToTripMinor(dailyLocalGroupInr, currency) * daysCount;
  const transportationMinor = outboundMinor + localTransportMinor + returnMinor;

  // 3. Food (per person across days — children weighted at 0.65x)
  const effectiveFoodEaters = adults + children * 0.65;
  const dailyFoodMinorPerPerson = convertInrToTripMinor(
    DAILY_FOOD_PER_PERSON_INR[style] || 1500,
    currency
  );
  const foodMinor = Math.round(dailyFoodMinorPerPerson * effectiveFoodEaters * daysCount);

  // 4. Activities & Tickets summed deterministically from scheduled stops
  let activitiesMinor = 0;
  let unknownCostItems = 0;
  for (const day of days) {
    for (const act of day.activities || []) {
      const costMinor = majorToMinor(act.estimatedCost || 0);
      activitiesMinor += costMinor;
      if (costMinor === 0 && act.activityType !== "ACCOMMODATION") {
        unknownCostItems += 1;
      }
    }
  }

  // 5. Subtotal + Taxes/Fees (5%) + Emergency Reserve (configurable, default 10%)
  const subtotalMinor =
    accommodationMinor + transportationMinor + foodMinor + activitiesMinor;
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
      rateTimestamp: new Date().toISOString(),
    },
    disclaimer:
      unknownCostItems > 0
        ? `${unknownCostItems} scheduled stop(s) have unverified/unknown ticket costs and are excluded from totals.`
        : "Calculated deterministically from current accommodation, transport, dining, and activity estimates.",
  };
}
