import { haversineDistanceKm } from "@/lib/recommendations";
import { geocodeLocation } from "@/lib/geoapify";

const INDIA_HILLS_KEYWORDS = ["manali", "shimla", "leh", "ladakh", "darjeeling", "gangtok", "munnar", "ooty", "spiti", "kasol", "rishikesh", "nainital", "mussoorie", "coorg"];

function buildExternalTransitLinks(origin, destination) {
  const o = encodeURIComponent(origin || "");
  const d = encodeURIComponent(destination || "");
  return {
    irctcRail: `https://www.irctc.co.in/nget/train-search`,
    redBus: `https://www.redbus.in/`,
    googleFlights: `https://www.google.com/travel/flights?q=Flights%20to%20${d}%20from%20${o}`,
    googleTransitDirections: `https://www.google.com/maps/dir/?api=1&origin=${o}&destination=${d}&travelmode=transit`,
  };
}

export function getRegionalTravelAdvisories({ destination, startDate }) {
  const clean = String(destination || "").toLowerCase();
  const month = startDate ? new Date(startDate).getMonth() + 1 : null;
  const advisories = [];

  const isMountain = INDIA_HILLS_KEYWORDS.some((k) => clean.includes(k));
  if (isMountain) {
    advisories.push({
      type: "MOUNTAIN_TRAVEL",
      severity: "INFO",
      message:
        "Hill/mountain road speeds typically average 20–25 km/h due to hairpin terrain; avoid late-night hill driving and build extra transfer buffers.",
    });
  }

  if (isMountain && (clean.includes("manali") || clean.includes("ladakh") || clean.includes("spiti") || clean.includes("sikkim"))) {
    advisories.push({
      type: "PERMIT_CHECK",
      severity: "WARNING",
      message:
        "Verify regional permits before departure (e.g., Rohtang Pass permit, Inner Line Permit / Protected Area Permit for restricted border zones).",
    });
  }

  if (month && month >= 6 && month <= 9 && (isMountain || clean.includes("goa") || clean.includes("kerala") || clean.includes("mumbai") || clean.includes("india"))) {
    advisories.push({
      type: "MONSOON_ADVISORY",
      severity: "WARNING",
      message:
        "June–September monsoon season can cause heavy rainfall, coastal ferry suspensions, or hill landslide delays; keep indoor backup plans and flexible buffer times.",
    });
  }

  return advisories;
}

export const transportIntegrationService = {
  /**
   * Estimate intercity & local transport options + India rail/bus/auto planning ranges
   * without making false ticket/availability claims.
   */
  async searchTransport({
    origin, destination, travellers = 2, startDate = null, currency = "INR",
    originCoordinates = null, destinationCoordinates = null,
  }) {
    const cleanOrigin = String(origin || "").trim();
    const cleanDest = String(destination || "").trim();

    if (!cleanOrigin || !cleanDest) {
      return {
        options: [],
        advisories: [],
        verificationStatus: "UNAVAILABLE",
        disclaimer: "Origin and destination are required.",
      };
    }

    const [geoO, geoD] = await Promise.all([
      originCoordinates?.latitude != null && originCoordinates?.longitude != null
        ? originCoordinates
        : geocodeLocation(cleanOrigin),
      destinationCoordinates?.latitude != null && destinationCoordinates?.longitude != null
        ? destinationCoordinates
        : geocodeLocation(cleanDest),
    ]);

    const straightKm =
      geoO && geoD
        ? haversineDistanceKm(geoO.latitude, geoO.longitude, geoD.latitude, geoD.longitude)
        : null;
    const estRoadKm = straightKm != null ? Math.round(straightKm * 1.25) : 350;

    const links = buildExternalTransitLinks(cleanOrigin, cleanDest);
    const isIndiaTrip =
      (geoO?.country || "").toLowerCase() === "india" ||
      (geoD?.country || "").toLowerCase() === "india" ||
      currency === "INR";

    const options = [];

    if (isIndiaTrip) {
      for (const [mode, label, pricePerKm, capacity] of [
        ["CAR", "Self-drive car fuel and toll allowance", 9, 4],
        ["MOTORCYCLE", "Motorcycle fuel and toll allowance", 4, 2],
      ]) {
        options.push({
          mode,
          label,
          estimatedDurationHours: Math.max(1, Math.round((estRoadKm / 55) * 10) / 10),
          estimatedFarePerGroupInr: Math.round(Math.max(250, estRoadKm * pricePerKm)) * Math.ceil(travellers / capacity),
          isPerPerson: false,
          verificationStatus: "ESTIMATED",
          isLiveAvailability: false,
          bookingUrl: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(cleanOrigin)}&destination=${encodeURIComponent(cleanDest)}&travelmode=driving`,
          note: "Fuel and toll allowance. Rental, parking and driver fees depend on your arrangements.",
        });
      }
      if (estRoadKm <= 1600) {
        options.push({
          mode: "TRAIN",
          label: "Indian Railways (Vande Bharat / Express / 3AC)",
          estimatedDurationHours: Math.max(2, Math.round((estRoadKm / 62) * 10) / 10),
          estimatedFarePerPersonInr: Math.round(Math.max(350, estRoadKm * 1.85)),
          isPerPerson: true,
          verificationStatus: "ESTIMATED",
          isLiveAvailability: false,
          bookingUrl: links.irctcRail,
          note: "Check live seat quota, tatkal windows, and train numbers on IRCTC.",
        });
      }
      if (estRoadKm <= 750) {
        options.push({
          mode: "BUS",
          label: "Intercity AC Sleeper / Volvo Bus",
          estimatedDurationHours: Math.max(2.5, Math.round((estRoadKm / 46) * 10) / 10),
          estimatedFarePerPersonInr: Math.round(Math.max(400, estRoadKm * 2.2)),
          isPerPerson: true,
          verificationStatus: "ESTIMATED",
          isLiveAvailability: false,
          bookingUrl: links.redBus,
          note: "Overnight coaches save a hotel night on hill/highway corridors.",
        });
      }
      options.push({
        mode: "LOCAL_AUTO_CAB",
        label: "Local Auto-Rickshaw / Metro / Metered Cab (Daily Allowance)",
        estimatedDurationHours: null,
        estimatedFarePerGroupInr: Math.round(estRoadKm < 50 ? 600 : 1200),
        isPerPerson: false,
        verificationStatus: "ESTIMATED",
        isLiveAvailability: false,
        bookingUrl: links.googleTransitDirections,
        note: "Shared group estimate per sightseeing day in city/town centres.",
      });
    }

    if (estRoadKm >= 250) {
      options.push({
        mode: "FLIGHT",
        label: "Domestic / International Flight",
        estimatedDurationHours: Math.max(1.2, Math.round((1.5 + estRoadKm / 720) * 10) / 10),
        estimatedFarePerPersonInr: Math.round(Math.max(3500, estRoadKm * 5.2)),
        isPerPerson: true,
        verificationStatus: "ESTIMATED",
        isLiveAvailability: false,
        bookingUrl: links.googleFlights,
        note: "Fare excludes checked baggage fees and airport-to-hotel cab transfer.",
      });
    }

    return {
      origin: cleanOrigin,
      destination: cleanDest,
      estimatedDistanceKm: estRoadKm,
      usesFallbackDistance: straightKm == null,
      travellers,
      verificationStatus: "ESTIMATED",
      isLiveAvailability: false,
      disclaimer:
        "Planning estimates only — live train seat status, bus schedules, and flight fares are not confirmed. Verify schedules and book directly via the external links.",
      bookingLinks: links,
      advisories: getRegionalTravelAdvisories({ destination: cleanDest, startDate }),
      options,
    };
  },
};
