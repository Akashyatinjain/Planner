import { prisma } from "@/lib/db";

const STYLE_MULTIPLIER = {
  BUDGET: { label: "Budget Homestay / Hostel", defaultNightlyInr: 1600, tier: "low" },
  STANDARD: { label: "Boutique / 3-Star Stay", defaultNightlyInr: 4200, tier: "mid" },
  LUXURY: { label: "4–5 Star Resort / Heritage Stay", defaultNightlyInr: 11500, tier: "high" },
};

export const hotelsIntegrationService = {
  /**
   * Search stays for a destination.
   * Returns planning estimate ranges & legitimate booking deep links when a live booking
   * inventory API (`HOTEL_PROVIDER_API_KEY`) is not configured — never claiming fake availability.
   */
  async searchStays({
    destination,
    checkIn,
    checkOut,
    adults = 2,
    travelStyle = "STANDARD",
    currency = "INR",
  }) {
    const cleanDest = String(destination || "").trim();
    if (!cleanDest) {
      return {
        results: [],
        verificationStatus: "UNAVAILABLE",
        isLiveAvailability: false,
        disclaimer: "Destination is required to search stay estimates.",
      };
    }

    const nights =
      checkIn && checkOut
        ? Math.max(
            1,
            Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86_400_000)
          )
        : 3;

    const matched = await prisma.destination.findFirst({
      where: {
        OR: [
          { name: { contains: cleanDest.split(",")[0], mode: "insensitive" } },
          { city: { contains: cleanDest.split(",")[0], mode: "insensitive" } },
        ],
      },
      select: {
        name: true,
        country: true,
        avgDailyCostLow: true,
        avgDailyCostMid: true,
        avgDailyCostHigh: true,
        accommodationTips: true,
      },
    });

    const tips = Array.isArray(matched?.accommodationTips) ? matched.accommodationTips : [];
    const baseCfg = STYLE_MULTIPLIER[travelStyle] || STYLE_MULTIPLIER.STANDARD;

    const liveConfigured = Boolean(process.env.HOTEL_PROVIDER_API_KEY);
    const searchQuery = encodeURIComponent(`${cleanDest} hotels`);
    const bookingSearchUrl = `https://www.booking.com/searchresults.html?ss=${searchQuery}${
      checkIn ? `&checkin=${encodeURIComponent(String(checkIn).slice(0, 10))}` : ""
    }${checkOut ? `&checkout=${encodeURIComponent(String(checkOut).slice(0, 10))}` : ""}&group_adults=${adults}`;
    const googleHotelsUrl = `https://www.google.com/travel/hotels/${encodeURIComponent(cleanDest)}`;

    const tierConfigs = [
      {
        tier: "BUDGET",
        name: tips.find((t) => /budget/i.test(t.tier || ""))?.note || `${cleanDest} Budget Stays & Hostels`,
        nightly: matched ? Math.round(Number(matched.avgDailyCostLow) * 0.45) : 1400,
      },
      {
        tier: "STANDARD",
        name: tips.find((t) => /standard/i.test(t.tier || ""))?.note || `${cleanDest} Standard Boutique Stays`,
        nightly: matched ? Math.round(Number(matched.avgDailyCostMid) * 0.5) : baseCfg.defaultNightlyInr,
      },
      {
        tier: "LUXURY",
        name: tips.find((t) => /luxury/i.test(t.tier || ""))?.note || `${cleanDest} Heritage & Spa Resorts`,
        nightly: matched ? Math.round(Number(matched.avgDailyCostHigh) * 0.55) : 10500,
      },
    ];

    const roomsRequired = Math.max(1, Math.ceil(adults / 2));

    return {
      isLiveAvailability: liveConfigured && false,
      verificationStatus: "ESTIMATED",
      sourceProvider: liveConfigured ? "hotel-provider-pending" : "curated-budget-estimator",
      currency: matched ? "INR" : currency,
      nights,
      roomsRequired,
      disclaimer:
        "Planning estimate only — live room inventory and confirmed nightly rates are not fetched from a booking engine. Verify prices and availability on the provider link before booking.",
      bookingLinks: {
        bookingCom: bookingSearchUrl,
        googleHotels: googleHotelsUrl,
      },
      results: tierConfigs.map((item, idx) => ({
        id: `est-stay-${idx}-${item.tier.toLowerCase()}`,
        tier: item.tier,
        name: item.name,
        nights,
        roomsRequired,
        estimatedNightlyRate: item.nightly,
        estimatedTotalCost: item.nightly * nights * roomsRequired,
        verificationStatus: "ESTIMATED",
        isLiveAvailability: false,
        bookingUrl: bookingSearchUrl,
      })),
    };
  },
};
