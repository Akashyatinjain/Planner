import { prisma } from "@/lib/db";
import { CURATED_DESTINATIONS_FALLBACK } from "@/lib/curated-destinations";
import { placesIntegrationService } from "@/server/integrations/places/places.service";
import { weatherIntegrationService } from "@/server/integrations/weather/weather.service";
import { hotelsIntegrationService } from "@/server/integrations/hotels/hotels.service";
import { transportIntegrationService } from "@/server/integrations/transport/transport.service";
import { convertInrToTripMinor, dailyFoodMinor } from "./budget-calculator";
import { matchesPlaceName } from "./candidate-selector";
import { getUdaipurGuide } from "./udaipur-guide";

function inferPlaceAttributes(category, description, name = "") {
  const combined = `${category || ""} ${description || ""} ${name || ""}`.toLowerCase();
  const isFood = /food|catering|restaurant|cafe|dining|thali|chai|street/i.test(combined);
  const isMuseum = /museum|gallery|castle|palace|historic|fort|heritage/i.test(combined);
  const isTemple = /temple|shrine|mosque|church|gurudwara|monastery|spiritual/i.test(combined);
  const isShopping = /shopping|retail|market|bazaar|mall|commercial/i.test(combined);
  const isNature = /natural|park|nature|garden|viewpoint|beach|lake|hill|waterfall|trek|ghat/i.test(combined);
  const isAdventure = /adventure|rafting|paragliding|kayak|safari|zipline|theme park|ropeway/i.test(combined);
  const isIndoor = Boolean(
    !isNature && !isAdventure && (isMuseum || isShopping || isFood || isTemple || /haveli|gallery|show|dance/i.test(combined))
  );
  const queueTimeMin = isFood ? 10 : isMuseum || isAdventure ? 25 : isTemple ? 20 : isShopping ? 5 : 10;
  const bookingRequired = Boolean(isAdventure || /safari|show|dance|museum|palace|boat|ropeway/i.test(combined));
  const anchorType = isFood ? "FOOD" : isShopping ? "SHOPPING" : "SIGHTSEEING";
  return { isFood, isMuseum, isShopping, isNature, isAdventure, isIndoor, queueTimeMin, bookingRequired, anchorType };
}

function activityDetails(category, description, trip, name = "") {
  const attrs = inferPlaceAttributes(category, description, name);
  const toGroupCost = (price) =>
    convertInrToTripMinor(price, trip.currency) * (Number(trip.adultsCount || 1) + Number(trip.childrenCount || 0)) / 100;
  if (attrs.isFood) {
    return {
      activityType: "FOOD",
      anchorType: "FOOD",
      isIndoor: true,
      queueTimeMin: 10,
      bookingRequired: false,
      estimatedCost: Math.round(dailyFoodMinor(trip) * 0.38) / 100,
      costBasis: "Group meal allowance included in the daily food budget.",
      description: description || "Allow time to order and eat. Check the menu, opening hours and dietary options before setting off.",
    };
  }
  return {
    activityType: attrs.isMuseum
      ? "CULTURE"
      : attrs.isShopping
        ? "SHOPPING"
        : attrs.isNature
          ? "NATURE"
          : attrs.isAdventure
            ? "ADVENTURE"
            : "SIGHTSEEING",
    anchorType: attrs.anchorType,
    isIndoor: attrs.isIndoor,
    queueTimeMin: attrs.queueTimeMin,
    bookingRequired: attrs.bookingRequired,
    estimatedCost: toGroupCost(attrs.isMuseum || attrs.isAdventure ? 350 : attrs.isShopping ? 0 : 150),
    costBasis: attrs.isShopping
      ? "Browsing allowance. Shopping purchases are optional."
      : "Group allowance based on place type. Check actual admission and extras with the venue.",
    description: description || (attrs.isMuseum
      ? "Start with the main exhibits, then allow time for any secondary galleries included with admission. Check last entry and whether guided tours are available."
      : attrs.isNature
        ? "Take the main public path or viewpoint and allow time for a rest and photographs. Confirm local access and trail conditions."
        : attrs.isShopping
          ? "Browse the main stalls, compare prices and leave time to look around before buying."
          : "Use the listed address to find the main entrance. Start with the main visitor areas and confirm ticket or reservation requirements."),
  };
}

const TIMEZONE_BY_COUNTRY = {
  india: "Asia/Kolkata",
  japan: "Asia/Tokyo",
  thailand: "Asia/Bangkok",
  indonesia: "Asia/Makassar",
  uae: "Asia/Dubai",
  "united arab emirates": "Asia/Dubai",
  singapore: "Asia/Singapore",
  france: "Europe/Paris",
  switzerland: "Europe/Zurich",
  "united kingdom": "Europe/London",
  uk: "Europe/London",
  italy: "Europe/Rome",
};

export function resolveDestinationTimezone(country, explicitTz) {
  if (explicitTz) return explicitTz;
  const key = String(country || "").toLowerCase().trim();
  for (const [k, tz] of Object.entries(TIMEZONE_BY_COUNTRY)) {
    if (key.includes(k)) return tz;
  }
  return "Asia/Kolkata";
}

/**
 * Phases A & B: Destination verification and parallel real travel data retrieval.
 */
export async function verifyAndFetchTravelData({ trip, userId }) {
  const destSearch = await placesIntegrationService.searchDestinations(trip.destinationName, {
    limit: 4,
    userId,
  });

  const primaryCandidate = destSearch.results?.[0] || null;
  const resolvedLat = trip.destinationLat ?? primaryCandidate?.latitude ?? null;
  const resolvedLng = trip.destinationLng ?? primaryCandidate?.longitude ?? null;
  const resolvedCountry = trip.destinationCountry || primaryCandidate?.country || null;
  const resolvedCity = trip.destinationCity || primaryCandidate?.city || null;
  const timezone = resolveDestinationTimezone(
    resolvedCountry,
    trip.timezone || primaryCandidate?.timezone
  );

  // Bounded parallel external retrieval (Places, Weather, Stays estimate, Transport estimate)
  const [placesRes, weatherRes, staysRes, transitRes, curatedDest] = await Promise.all([
    placesIntegrationService.searchNearbyPlaces({
      latitude: resolvedLat,
      longitude: resolvedLng,
      interests: trip.interests || [],
      limit: 28,
      persist: true,
      userId,
      tripId: trip.id,
    }),
    weatherIntegrationService.getWeather({
      latitude: resolvedLat,
      longitude: resolvedLng,
      startDate: trip.startDate,
      endDate: trip.endDate,
      timezone,
      userId,
      tripId: trip.id,
    }),
    hotelsIntegrationService.searchStays({
      destination: trip.destinationName,
      checkIn: trip.startDate,
      checkOut: trip.endDate,
      adults: trip.adultsCount || 1,
      children: trip.childrenCount || 0,
    }),
    transportIntegrationService.searchTransport({
      origin: trip.originName,
      destination: trip.destinationName,
      travellers: (trip.adultsCount || 1) + (trip.childrenCount || 0),
      startDate: trip.startDate,
      currency: trip.currency || "INR",
      originCoordinates: { latitude: trip.originLat, longitude: trip.originLng, country: trip.originCountry },
      destinationCoordinates: { latitude: resolvedLat, longitude: resolvedLng, country: resolvedCountry },
    }),
    prisma.destination.findFirst({
      where: {
        OR: [
          ...(trip.destinationId ? [{ id: trip.destinationId }] : []),
          {
            name: {
              contains: resolvedCity || trip.destinationName.split(",")[0],
              mode: "insensitive",
            },
          },
        ],
      },
      select: {
        id: true,
        name: true,
        country: true,
        avgDailyCostLow: true,
        avgDailyCostMid: true,
        avgDailyCostHigh: true,
        topAttractions: true,
        localFood: true,
      },
    }),
  ]);

  const liveCandidates = (placesRes.places || []).map((p, idx) => ({
    candidateId: p.id || `ext:${p.provider}:${p.externalId || idx}`,
    placeReferenceId: p.id || null,
    externalPlaceId: p.externalId || null,
    provider: p.provider,
    name: p.canonicalName,
    address: p.formattedAddress || trip.destinationName,
    cityName: resolvedCity || trip.destinationName.split(",")[0].trim(),
    latitude: p.latitude,
    longitude: p.longitude,
    category: p.category || "attraction",
    categories: p.categories || [],
    openingHoursText: p.openingHoursText || null,
    openingHoursJson: p.openingHoursJson || null,
    weeklyClosedDays: p.weeklyClosedDays || [],
    rating: p.rating ?? null,
    reviewCount: p.reviewCount ?? null,
    estimatedDurationMin: p.estimatedDurationMin || 75,
    accessibilitySummary: p.accessibilitySummary || null,
    ...activityDetails(p.category || p.categories?.join(" "), p.description, trip, p.canonicalName),
    sourceUrl: p.sourceUrl || null,
    verificationStatus: p.verificationStatus || "VERIFIED",
    sourceProvider: p.provider,
  }));

  // Multi-city support: pull POIs for additionalDestinations as well
  const extraStops = Array.isArray(trip.additionalDestinations) ? trip.additionalDestinations : [];
  for (const rawStop of extraStops.slice(0, 4)) {
    const stopObj = typeof rawStop === "string" ? { name: rawStop } : rawStop;
    if (!stopObj?.name) continue;
    let sLat = stopObj.latitude ?? null;
    let sLng = stopObj.longitude ?? null;
    if (sLat == null || sLng == null) {
      const geo = await placesIntegrationService.searchDestinations(stopObj.name, { limit: 1, userId });
      sLat = geo.results?.[0]?.latitude ?? null;
      sLng = geo.results?.[0]?.longitude ?? null;
    }
    if (sLat != null && sLng != null) {
      const extraRes = await placesIntegrationService.searchNearbyPlaces({
        latitude: sLat,
        longitude: sLng,
        interests: trip.interests || [],
        limit: 10,
        persist: true,
        userId,
        tripId: trip.id,
      });
      const stopCity = stopObj.city || stopObj.name.split(",")[0].trim();
      for (const [eIdx, ep] of (extraRes.places || []).entries()) {
        liveCandidates.push({
          candidateId: ep.id || `ext:${ep.provider}:extra:${stopCity}:${ep.externalId || eIdx}`,
          placeReferenceId: ep.id || null,
          externalPlaceId: ep.externalId || null,
          provider: ep.provider,
          name: ep.canonicalName,
          address: ep.formattedAddress || stopObj.name,
          cityName: stopCity,
          latitude: ep.latitude,
          longitude: ep.longitude,
          category: ep.category || "attraction",
          categories: ep.categories || [],
          openingHoursText: ep.openingHoursText || null,
          openingHoursJson: ep.openingHoursJson || null,
          weeklyClosedDays: ep.weeklyClosedDays || [],
          rating: ep.rating ?? null,
          reviewCount: ep.reviewCount ?? null,
          estimatedDurationMin: ep.estimatedDurationMin || 75,
          accessibilitySummary: ep.accessibilitySummary || null,
          ...activityDetails(ep.category || ep.categories?.join(" "), ep.description, trip, ep.canonicalName),
          sourceUrl: ep.sourceUrl || null,
          verificationStatus: ep.verificationStatus || "VERIFIED",
          sourceProvider: ep.provider,
        });
      }
    }
  }

  const travellers = Number(trip.adultsCount || 1) + Number(trip.childrenCount || 0);
  const groupPrice = (price) => convertInrToTripMinor(price, trip.currency) * travellers / 100;
  const destinationGuide = getUdaipurGuide(trip.destinationName, groupPrice, trip.durationDays);
  const guide = destinationGuide.length ? destinationGuide : getUdaipurGuide(resolvedCity, groupPrice, trip.durationDays);
  const effectiveCuratedDest =
    curatedDest ||
    CURATED_DESTINATIONS_FALLBACK.find((d) => {
      const token = (resolvedCity || trip.destinationName.split(",")[0] || "").trim().toLowerCase();
      return (
        token &&
        (String(d.name || "").toLowerCase().includes(token) ||
          String(d.city || "").toLowerCase().includes(token))
      );
    }) ||
    null;

  const curatedCandidates = [];
  if (!guide.length && effectiveCuratedDest) {
    const editorialAttractions = Array.isArray(effectiveCuratedDest.topAttractions)
      ? effectiveCuratedDest.topAttractions
      : [];
    const editorialFood = Array.isArray(effectiveCuratedDest.localFood) ? effectiveCuratedDest.localFood : [];
    const baseLat = resolvedLat ?? effectiveCuratedDest.latitude ?? null;
    const baseLng = resolvedLng ?? effectiveCuratedDest.longitude ?? null;

    curatedCandidates.push(
      ...editorialAttractions.map((item, idx) => ({
        candidateId: `editorial:${effectiveCuratedDest.slug || effectiveCuratedDest.id || "india"}:attr:${idx}`,
        placeReferenceId: null,
        externalPlaceId: null,
        provider: "curated-editorial-guide",
        name: item.name,
        address: `${effectiveCuratedDest.name}, ${effectiveCuratedDest.country || "India"}`,
        cityName: effectiveCuratedDest.name,
        latitude: item.latitude ?? (baseLat != null ? Number((baseLat + ((idx % 3) - 1) * 0.007).toFixed(5)) : null),
        longitude: item.longitude ?? (baseLng != null ? Number((baseLng + (Math.floor(idx / 3) - 1) * 0.007).toFixed(5)) : null),
        category: item.category || "SIGHTSEEING",
        categories: [item.category || "SIGHTSEEING"],
        openingHoursText: null,
        openingHoursJson: null,
        weeklyClosedDays: [],
        rating: null,
        reviewCount: null,
        estimatedDurationMin: 90,
        accessibilitySummary: null,
        ...activityDetails(item.category, item.description || item.note, trip, item.name),
        sourceUrl: null,
        verificationStatus: "ESTIMATED",
        sourceProvider: "curated-editorial-guide",
      })),
      ...editorialFood.map((f, idx) => ({
        candidateId: `editorial:${effectiveCuratedDest.slug || effectiveCuratedDest.id || "india"}:food:${idx}`,
        placeReferenceId: null,
        externalPlaceId: null,
        provider: "curated-editorial-guide",
        name: `${f.name} Dining Stop`,
        address: `${effectiveCuratedDest.name}, ${effectiveCuratedDest.country || "India"}`,
        cityName: effectiveCuratedDest.name,
        latitude: baseLat != null ? Number((baseLat + 0.003 * (idx + 1)).toFixed(5)) : null,
        longitude: baseLng != null ? Number((baseLng - 0.003 * (idx + 1)).toFixed(5)) : null,
        category: "FOOD",
        categories: ["FOOD", "Local food"],
        openingHoursText: null,
        openingHoursJson: null,
        weeklyClosedDays: [],
        rating: null,
        reviewCount: null,
        estimatedDurationMin: 60,
        accessibilitySummary: null,
        ...activityDetails("FOOD", f.note, trip, f.name),
        sourceUrl: null,
        verificationStatus: "ESTIMATED",
        sourceProvider: "curated-editorial-guide",
      })),
    );
  }

  const matchedLive = new Set();
  const enrichedGuide = guide.map((stop) => {
    const live = liveCandidates.find((candidate) => candidate.category !== "FOOD" &&
      (matchesPlaceName(candidate, stop.name) || stop.aliases.some((alias) => matchesPlaceName(candidate, alias))));
    if (!live) return stop;
    matchedLive.add(live.candidateId);
    return {
      ...stop,
      placeReferenceId: live.placeReferenceId,
      externalPlaceId: live.externalPlaceId,
      latitude: live.latitude ?? stop.latitude,
      longitude: live.longitude ?? stop.longitude,
      openingHoursText: live.openingHoursText || stop.openingHoursText,
      weeklyClosedDays: live.weeklyClosedDays,
      verificationStatus: live.verificationStatus,
    };
  });
  const candidates = [
    ...enrichedGuide,
    ...liveCandidates.filter((stop) => !matchedLive.has(stop.candidateId)),
    ...curatedCandidates,
  ];

  return {
    destination: {
      resolvedLat,
      resolvedLng,
      resolvedCountry,
      resolvedCity,
      timezone,
      ambiguityCandidates: destSearch.results || [],
      source: destSearch.source,
    },
    candidates,
    weather: weatherRes,
    stays: staysRes,
    transport: transitRes,
    curatedDest,
  };
}
