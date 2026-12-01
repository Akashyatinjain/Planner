import { INDIA_PART_1 } from "./india-regions-part1.js";
import { INDIA_PART_2 } from "./india-regions-part2.js";
import { INDIA_PART_3 } from "./india-regions-part3.js";
import { INDIA_PART_4 } from "./india-regions-part4.js";
import { VERIFIED_MEDIA } from "./verified-media.js";

export const EXPLORE_CATEGORIES = [
  "Mountains",
  "Beaches",
  "Heritage and History",
  "Spiritual and Religious",
  "Wildlife and Nature",
  "Adventure",
  "Desert Destinations",
  "Hill Stations",
  "Island Destinations",
  "Hidden Gems",
  "Cultural Experiences",
  "Weekend Getaways",
  "Budget-Friendly",
];

export const INDIA_REGIONS = ["North", "South", "East", "West", "Central", "Northeast", "Islands"];

export const TRAVELLER_TYPES = [
  { id: "SOLO", label: "Solo Explorer" },
  { id: "COUPLE", label: "Couples" },
  { id: "FAMILY", label: "Family" },
  { id: "FRIENDS", label: "Friends" },
];

export function getRegionalFallbackImage(dest = {}) {
  const state = String(dest.state || "").toLowerCase();
  const region = String(dest.region || "").toLowerCase();
  if (state.includes("goa") || region === "islands" || state.includes("daman")) {
    return "/illustrations/regions/goa.webp";
  }
  if (
    state.includes("kerala") ||
    state.includes("karnataka") ||
    state.includes("tamil nadu") ||
    state.includes("andhra") ||
    state.includes("telangana") ||
    state.includes("puducherry") ||
    region === "south"
  ) {
    return "/illustrations/regions/kerala.webp";
  }
  if (
    state.includes("himachal") ||
    state.includes("uttarakhand") ||
    state.includes("kashmir") ||
    state.includes("ladakh")
  ) {
    return "/illustrations/regions/himachal.webp";
  }
  if (state.includes("rajasthan") || state.includes("gujarat")) {
    return "/illustrations/regions/rajasthan.webp";
  }
  if (state.includes("maharashtra")) {
    return "/illustrations/regions/maharashtra.webp";
  }
  if (
    region === "northeast" ||
    state.includes("sikkim") ||
    state.includes("assam") ||
    state.includes("meghalaya") ||
    state.includes("arunachal") ||
    state.includes("nagaland") ||
    state.includes("manipur") ||
    state.includes("mizoram") ||
    state.includes("tripura")
  ) {
    return "/illustrations/regions/northeast.webp";
  }
  return "/illustrations/regions/varanasi.webp";
}

function buildSuggestedItinerary(raw) {
  const daysCount = Math.max(2, Math.min(Number(raw.days) || 3, 7));
  const attractions = Array.isArray(raw.attractions) ? raw.attractions : [];
  const culture = Array.isArray(raw.culture) ? raw.culture : [];
  const adventure = Array.isArray(raw.adventure) ? raw.adventure : [];
  const food = Array.isArray(raw.food) ? raw.food : [];
  const itinerary = [];

  for (let d = 1; d <= daysCount; d++) {
    const activities = [];
    if (d === 1) {
      activities.push(`Arrive in ${raw.city || raw.name} and settle into your stay`);
      if (attractions[0]) {
        activities.push(`Explore ${attractions[0].name}: ${attractions[0].description}`);
      }
      if (food[0]) {
        activities.push(`Sample regional cuisine: ${food[0].name}`);
      }
      itinerary.push({
        day: d,
        title: `Arrival & First Taste of ${raw.name}`,
        activities,
      });
      continue;
    }

    if (d === daysCount) {
      if (culture[d % Math.max(1, culture.length)]) {
        activities.push(culture[d % Math.max(1, culture.length)]);
      }
      if (food[1] || food[0]) {
        activities.push(`Enjoy a farewell meal with ${(food[1] || food[0]).name}`);
      }
      activities.push(`Visit local artisan markets before departure (${raw.railway || raw.airport || "transit hub"})`);
      itinerary.push({
        day: d,
        title: `Culture, Local Bazaars & Departure`,
        activities,
      });
      continue;
    }

    const attr = attractions[(d - 1) % Math.max(1, attractions.length)];
    const adv = adventure[(d - 2) % Math.max(1, adventure.length)];
    const cul = culture[(d - 2) % Math.max(1, culture.length)];
    if (attr) activities.push(`Morning visit: ${attr.name} — ${attr.description}`);
    if (adv) activities.push(`Active highlight: ${adv}`);
    if (cul && activities.length < 3) activities.push(`Evening immersion: ${cul}`);

    itinerary.push({
      day: d,
      title: attr ? `${attr.name} & Regional Discovery` : `Exploring ${raw.name} — Day ${d}`,
      activities,
    });
  }

  return itinerary;
}

function buildTransportOptions(raw) {
  const opts = [];
  if (raw.airport) opts.push({ mode: "Flight", note: raw.airport });
  if (raw.railway) opts.push({ mode: "Train", note: raw.railway });
  opts.push({
    mode: "Local Transit",
    note: raw.region === "Islands"
      ? "Scheduled inter-island catamarans, ferries, and local island cabs."
      : "Regional state buses, app cabs, autos, or hired hill-experienced cars.",
  });
  return opts;
}

function buildAccommodationTips(raw) {
  const [low = 1600, mid = 3800, high = 9000] = Array.isArray(raw.cost) ? raw.cost : [];
  return [
    { tier: "Budget", note: `Homestays, zopadpatti/hostels & guesthouses (~₹${low}/day est. total travel pace)` },
    { tier: "Standard", note: `Boutique heritage hotels & curated lodges (~₹${mid}/day est.)` },
    { tier: "Luxury", note: `Signature resorts, wellness estates & premier stays (~₹${high}+/day est.)` },
  ];
}

function toDatabaseDestination(raw) {
  const media = VERIFIED_MEDIA[raw.slug] || {};
  const fallbackImg = getRegionalFallbackImage(raw);
  const coverImage = media.coverImage || fallbackImg;
  const galleryImages = Array.isArray(media.galleryImages) && media.galleryImages.length > 0
    ? media.galleryImages
    : [coverImage];

  const categories = Array.from(new Set(raw.categories || []));
  const isHiddenGem = categories.includes("Hidden Gems") || Number(raw.popularityScore || 80) <= 84;

  return {
    slug: raw.slug,
    name: raw.name,
    country: "India",
    state: raw.state,
    region: raw.region,
    city: raw.city || raw.name,
    catalogTier: "INDIA_100",
    summary: raw.summary,
    description: raw.description,
    coverImage,
    galleryImages,
    latitude: Number(raw.lat),
    longitude: Number(raw.lng),
    bestSeason: raw.bestSeason,
    bestMonths: raw.bestMonths || [],
    recommendedDays: Number(raw.days) || 3,
    avgDailyCostLow: Number(raw.cost?.[0] || 1600),
    avgDailyCostMid: Number(raw.cost?.[1] || 3800),
    avgDailyCostHigh: Number(raw.cost?.[2] || 9000),
    currency: "INR",
    categories,
    tags: Array.from(new Set(raw.tags || [])),
    travellerTypes: raw.travellers || ["SOLO", "COUPLE", "FAMILY", "FRIENDS"],
    topAttractions: raw.attractions || [],
    transportOptions: buildTransportOptions(raw),
    accommodationTips: buildAccommodationTips(raw),
    localFood: raw.food || [],
    culturalExperiences: raw.culture || [],
    adventureActivities: raw.adventure || [],
    nearbyDestinations: raw.nearby || [],
    suggestedItinerary: buildSuggestedItinerary(raw),
    travelTips: raw.tips || [],
    nearestAirport: raw.airport || null,
    nearestRailway: raw.railway || null,
    permitRequirements: raw.permit || null,
    accessibilityScore: raw.permit ? 3 : 4,
    popularityScore: Number(raw.popularityScore) || 82,
    isFeatured: Boolean(raw.isFeatured),
    isIndian: true,
    isTrending: Boolean(raw.isTrending),
    isHiddenGem,
    dataSourceLabel: "TripCraft Editorial India Guide & Wikimedia Commons",
  };
}

const RAW_PARTS = [...INDIA_PART_1, ...INDIA_PART_2, ...INDIA_PART_3, ...INDIA_PART_4];

export const INDIAN_DESTINATIONS_100 = RAW_PARTS.map(toDatabaseDestination);
export const INDIAN_DESTINATION_SLUGS = new Set(INDIAN_DESTINATIONS_100.map((d) => d.slug));
