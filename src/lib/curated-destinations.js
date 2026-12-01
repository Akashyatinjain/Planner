import { prisma } from "@/lib/db";
import { getRegionalTheme } from "@/config/regional-themes";

/**
 * Curated fallback dataset & artwork enrichment for editorial destination guides.
 * Estimates carry transparent labels and never pose as live ticket inventory.
 */
export const CURATED_DESTINATIONS_FALLBACK = [
  {
    id: "curated-jaipur",
    slug: "jaipur-rajasthan",
    name: "Jaipur",
    country: "India",
    state: "Rajasthan",
    city: "Jaipur",
    regionSubtitle: "Rajasthan — Land of Kings",
    summary: "Sandstone palaces, hilltop forts, vibrant block-print bazaars, and royal Rajput heritage.",
    description:
      "Rajasthan's walled capital unites monumental Rajput craftsmanship—from Amber Fort and sunlit Hawa Mahal jharokhas to astronomical precision at Jantar Mantar—with warm sandstone lanes, traditional textiles, and rich Rajasthani thalis.",
    coverImage: "/illustrations/regions/rajasthan.webp",
    galleryImages: ["/illustrations/regions/rajasthan.webp"],
    latitude: 26.9124,
    longitude: 75.7873,
    bestSeason: "October – March",
    bestMonths: ["October", "November", "December", "January", "February", "March"],
    recommendedDays: 4,
    avgDailyCostLow: 2000,
    avgDailyCostMid: 4800,
    avgDailyCostHigh: 14000,
    currency: "INR",
    categories: ["Heritage", "History", "Culture", "Photography", "Shopping", "Food trails"],
    tags: ["Heritage", "Family-friendly", "Weekend getaway"],
    topAttractions: [
      { name: "Amber Fort", category: "Heritage", description: "Hilltop marble and honey sandstone fortress overlooking Maota Lake." },
      { name: "Hawa Mahal", category: "Architecture", description: "Iconic five-story sandstone facade with 953 carved jharokhas." },
      { name: "City Palace & Jantar Mantar", category: "Culture", description: "Courtyard museums and UNESCO masonry astronomy instruments." },
    ],
    transportOptions: [
      { mode: "Train", note: "Shatabdi & Vande Bharat connections from New Delhi (~4.5 hrs)." },
      { mode: "Public transportation", note: "Jaipur Metro, e-rickshaws, and metered city cabs." },
    ],
    accommodationTips: [
      { tier: "Standard", note: "Restored heritage haveli guesthouses in Bani Park or C-Scheme." },
      { tier: "Luxury", note: "Classic palace courtyard stays along Bhawani Singh Road." },
    ],
    localFood: [
      { name: "Dal Baati Churma", note: "Slow-baked whole wheat spheres paired with panchmel lentils and jaggery." },
      { name: "Pyaaz Kachori", note: "Flaky breakfast pastry spiced with fennel and caramelized onion." },
    ],
    nearbyDestinations: ["Pushkar", "Ajmer", "Udaipur"],
    accessibilityScore: 4,
    popularityScore: 96,
    isFeatured: true,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Vintage Gouache Illustration · Est. Ranges",
  },
  {
    id: "curated-manali",
    slug: "manali-himachal-pradesh",
    name: "Manali",
    country: "India",
    state: "Himachal Pradesh",
    city: "Manali",
    regionSubtitle: "Himachal — Into the Himalayas",
    summary: "Deodar cedar forests, Beas riverside cafés, timber pagoda temples, and high alpine passes.",
    description:
      "Tucked inside the Kullu Valley, Manali invites slow mountain mornings under towering pines, stone-and-timber Kathkuni heritage temples, hot springs in Vashisht, and high-altitude crossings into Lahaul.",
    coverImage: "/illustrations/regions/himachal.webp",
    galleryImages: ["/illustrations/regions/himachal.webp"],
    latitude: 32.2432,
    longitude: 77.1892,
    bestSeason: "March – June, October – February",
    bestMonths: ["March", "April", "May", "June", "October", "December", "January"],
    recommendedDays: 5,
    avgDailyCostLow: 1800,
    avgDailyCostMid: 4200,
    avgDailyCostHigh: 9500,
    currency: "INR",
    categories: ["Mountains", "Adventure", "Nature", "Road trips"],
    tags: ["Weekend getaway", "Budget-friendly", "Himalayas"],
    topAttractions: [
      { name: "Hadimba Devi Temple", category: "Heritage", description: "16th-century cedar pagoda sheltered in Dhungri Forest." },
      { name: "Solang Valley", category: "Adventure", description: "Alpine meadow gateway for ropeways and winter snow trails." },
      { name: "Old Manali & Vashisht", category: "Culture", description: "Stone alleys, orchard lanes, and natural sulphur springs." },
    ],
    transportOptions: [
      { mode: "Bus", note: "Overnight HRTC / Volvo hill coaches from Delhi & Chandigarh." },
      { mode: "Car", note: "Scenic Kullu Valley highway drive; allow extra hill buffer time." },
    ],
    accommodationTips: [
      { tier: "Budget", note: "Backpacker hostels and timber homestays in Old Manali." },
      { tier: "Standard", note: "Orchard cottages along Log Huts and Prini slopes." },
    ],
    localFood: [
      { name: "Siddu", note: "Steamed walnut-stuffed Himachali sourdough served warm with clarified butter." },
      { name: "Babru & Dham", note: "Ceremonial Kullu feast served on leaf platters." },
    ],
    nearbyDestinations: ["Kasol", "Naggar", "Keylong"],
    accessibilityScore: 3,
    popularityScore: 95,
    isFeatured: true,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Vintage Gouache Illustration · Est. Ranges",
  },
  {
    id: "curated-munnar-kerala",
    slug: "munnar-kerala",
    name: "Kerala Backwaters & Munnar",
    country: "India",
    state: "Kerala",
    city: "Alappuzha & Munnar",
    regionSubtitle: "Kerala — God's Own Country",
    summary: "Sunset kettuvallam houseboats, mist-laced Western Ghat tea hills, and quiet palm lagoons.",
    description:
      "Drift along emerald canals lined with coconut groves in Alappuzha before ascending misty spice-scented switchbacks into Munnar's rolling tea plantations and Kumarakom bird sanctuaries.",
    coverImage: "/illustrations/regions/kerala.webp",
    galleryImages: ["/illustrations/regions/kerala.webp"],
    latitude: 10.0889,
    longitude: 77.0595,
    bestSeason: "September – March",
    bestMonths: ["September", "October", "November", "December", "January", "February", "March"],
    recommendedDays: 5,
    avgDailyCostLow: 2400,
    avgDailyCostMid: 5500,
    avgDailyCostHigh: 14500,
    currency: "INR",
    categories: ["Nature", "Relaxation", "Wildlife", "Food trails", "Hidden gems"],
    tags: ["Romantic", "Family-friendly", "Slow travel"],
    topAttractions: [
      { name: "Vembanad Canal Cruise", category: "Nature", description: "Traditional wooden country boat floats past village toddy shops." },
      { name: "Eravikulam Tea Ridges", category: "Wildlife", description: "Rolling shola grasslands home to endangered Nilgiri tahr." },
      { name: "Fort Kochi Art Quarter", category: "Heritage", description: "Chinese fishing nets, heritage spice warehouses, and murals." },
    ],
    transportOptions: [
      { mode: "Train", note: "Coastal Konkan & Southern Railway corridors into Ernakulam." },
      { mode: "Car", note: "Hill drives from Kochi airport (~4 hrs to Munnar)." },
    ],
    accommodationTips: [
      { tier: "Standard", note: "Heritage canal homestays and cardamom-estate bungalows." },
      { tier: "Luxury", note: "Lakeside Ayurvedic retreats around Kumarakom." },
    ],
    localFood: [
      { name: "Appam & Vegetable Stew", note: "Lacy fermented rice hoppers simmered with fresh coconut milk." },
      { name: "Malabar Sadya", note: "Festive multi-course vegetarian feast served on banana leaf." },
    ],
    nearbyDestinations: ["Fort Kochi", "Kumarakom", "Varkala"],
    accessibilityScore: 4,
    popularityScore: 94,
    isFeatured: true,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Vintage Gouache Illustration · Est. Ranges",
  },
  {
    id: "curated-goa",
    slug: "goa-india",
    name: "Goa",
    country: "India",
    state: "Goa",
    city: "Panaji",
    regionSubtitle: "Goa — Where the Sea Meets the Soul",
    summary: "Ochre Latin quarters, crescent Arabian Sea coves, spice estates, and serene coastal sunsets.",
    description:
      "Beyond energetic northern shores, Goa opens into terracotta-tiled Fontainhas alleys, quiet Southern crescents in Palolem and Agonda, sunlit laterite sea forts, and soulful Konkani kitchens.",
    coverImage: "/illustrations/regions/goa.webp",
    galleryImages: ["/illustrations/regions/goa.webp"],
    latitude: 15.2993,
    longitude: 74.124,
    bestSeason: "November – February",
    bestMonths: ["November", "December", "January", "February"],
    recommendedDays: 5,
    avgDailyCostLow: 2200,
    avgDailyCostMid: 5200,
    avgDailyCostHigh: 13000,
    currency: "INR",
    categories: ["Beaches", "Relaxation", "Food trails", "Heritage", "Road trips"],
    tags: ["Romantic", "Friends", "Coastal"],
    topAttractions: [
      { name: "Fontainhas Quarter", category: "Heritage", description: "Ochre and cobalt Indo-Portuguese courtyard alleys in Panaji." },
      { name: "Palolem & Agonda Coves", category: "Beaches", description: "Quiet southern horseshoe beaches framed by coconut palms." },
      { name: "Divar Island Ferry", category: "Hidden gems", description: "Slow village roads and hilltop chapel vistas across the Mandovi." },
    ],
    transportOptions: [
      { mode: "Train", note: "Konkan Railway scenic route stopping at Madgaon & Thivim." },
      { mode: "Rental scooter", note: "Relaxed coastal loops connecting villages and coves." },
    ],
    accommodationTips: [
      { tier: "Standard", note: "Restored courtyard villas in Fontainhas or Assagao." },
      { tier: "Luxury", note: "Palm-shaded beach cottages across South Goa." },
    ],
    localFood: [
      { name: "Konkan Curry & Poi", note: "Wood-fired local Goan breads paired with coconut-kokum spice." },
      { name: "Bebinca", note: "Slow-caramelized seven-layered Goan celebratory dessert." },
    ],
    nearbyDestinations: ["Gokarna", "Dudhsagar Falls", "Chorla Ghat"],
    accessibilityScore: 4,
    popularityScore: 95,
    isFeatured: true,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Vintage Gouache Illustration · Est. Ranges",
  },
  {
    id: "curated-varanasi",
    slug: "varanasi-uttar-pradesh",
    name: "Varanasi",
    country: "India",
    state: "Uttar Pradesh",
    city: "Varanasi",
    regionSubtitle: "Varanasi — Timeless Riverfront",
    summary: "Ancient carved sandstone ghats, dawn river boats, handloom Banarasi silk alleys, and spiritual rhythm.",
    description:
      "One of the world's oldest continuously inhabited cities unfolds in warm sandstone tiers beside the crescent curve of the Ganga—awaking each morning to temple bells, classical shehnai strains, and wooden oars.",
    coverImage: "/illustrations/regions/varanasi.webp",
    galleryImages: ["/illustrations/regions/varanasi.webp"],
    latitude: 25.3176,
    longitude: 82.9739,
    bestSeason: "October – March",
    bestMonths: ["October", "November", "December", "January", "February", "March"],
    recommendedDays: 3,
    avgDailyCostLow: 1500,
    avgDailyCostMid: 3800,
    avgDailyCostHigh: 10500,
    currency: "INR",
    categories: ["Spiritual journeys", "Heritage", "Culture", "Photography", "Food trails"],
    tags: ["Heritage", "Spiritual", "Festivals"],
    topAttractions: [
      { name: "Assi to Dashashwamedh Ghat Walk", category: "Spiritual journeys", description: "Dawn stroll along centuries-old stone riverside steps." },
      { name: "Sarnath Buddhist Stupa", category: "Heritage", description: "Tranquil garden park and Ashokan stone ruins 10 km north." },
      { name: "Ramnagar Heritage Fort", category: "Culture", description: "18th-century sandstone riverbank bastion across the river." },
    ],
    transportOptions: [
      { mode: "Train", note: "Vande Bharat and overnight express trains from Delhi (~8 hrs)." },
      { mode: "Walking", note: "Galies (pedestrian stone lanes) are best explored early morning on foot." },
    ],
    accommodationTips: [
      { tier: "Standard", note: "Heritage riverfront guesthouses near Assi or Chet Singh Ghat." },
    ],
    localFood: [
      { name: "Kachori Sabzi & Jalebi", note: "Traditional dawn ghat breakfast from copper cauldrons." },
      { name: "Malaiyo", note: "Winter-only saffron cardamom milk foam served in earthen kulhads." },
    ],
    nearbyDestinations: ["Sarnath", "Prayagraj", "Chunar Fort"],
    accessibilityScore: 3,
    popularityScore: 92,
    isFeatured: true,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Vintage Gouache Illustration · Est. Ranges",
  },
  {
    id: "curated-maharashtra",
    slug: "maharashtra-sahyadris",
    name: "Sahyadri Forts & Konkan",
    country: "India",
    state: "Maharashtra",
    city: "Pune & Mahabaleshwar",
    regionSubtitle: "Maharashtra — Forts, Forests & Coastlines",
    summary: "Dramatic Sahyadri basalt cliff citadels, misty Western Ghat plateaus, and rugged coastal forts.",
    description:
      "Carved into volcanic Sahyadri ridges and coastal headlands, Maharashtra pairs historic Maratha hill forts like Sinhagad, Raigad, and Pratapgad with Kaas plateau wildflowers and serene Konkan bays.",
    coverImage: "/illustrations/regions/maharashtra.webp",
    galleryImages: ["/illustrations/regions/maharashtra.webp"],
    latitude: 17.9237,
    longitude: 73.6586,
    bestSeason: "August – February",
    bestMonths: ["August", "September", "October", "November", "December", "January", "February"],
    recommendedDays: 4,
    avgDailyCostLow: 1700,
    avgDailyCostMid: 4000,
    avgDailyCostHigh: 9800,
    currency: "INR",
    categories: ["Heritage", "Adventure", "Mountains", "Road trips", "Beaches"],
    tags: ["Road trip", "Monsoon mist", "Heritage"],
    topAttractions: [
      { name: "Pratapgad Hill Fortress", category: "Heritage", description: "Winding stone ramparts commanding cloud-draped valley views." },
      { name: "Kaas Valley Plateau", category: "Nature", description: "Seasonal botanical biodiversity tableland near Satara." },
      { name: "Sindhudurg Sea Bastion", category: "Heritage", description: "Coastal island stonework reached by small Konkan ferries." },
    ],
    transportOptions: [
      { mode: "Train", note: "Deccan Queen & Konkan rail corridors from Mumbai / Pune." },
      { mode: "Car", note: "Ghat road loops linking hill towns and quiet sea beaches." },
    ],
    accommodationTips: [
      { tier: "Standard", note: "Verdant estate retreats around Panchgani and Tarkarli." },
    ],
    localFood: [
      { name: "Puran Poli & Pithla Bhakri", note: "Hearty millet flatbreads and festive sweet lentil flatbreads." },
      { name: "Solkadhi", note: "Cooling pink kokum and coconut milk coastal digestive." },
    ],
    nearbyDestinations: ["Pune", "Alibaug", "Ratnagiri"],
    accessibilityScore: 3,
    popularityScore: 89,
    isFeatured: true,
    isIndian: true,
    isTrending: false,
    dataSourceLabel: "Vintage Gouache Illustration · Est. Ranges",
  },
  {
    id: "curated-meghalaya",
    slug: "meghalaya-northeast",
    name: "Meghalaya & Shillong",
    country: "India",
    state: "Meghalaya",
    city: "Shillong & Sohra",
    regionSubtitle: "North-East India — Above the Clouds",
    summary: "Living bio-engineered root bridges, plunging canyon cascades, and pine-clad Khasi plateaus.",
    description:
      "The abode of clouds blends Shillong's vintage timber architecture and acoustic cafe culture with Sohra's thunderous limestone canyon waterfalls, Dawki's glassy Umngot river, and Khasi heritage forests.",
    coverImage: "/illustrations/regions/northeast.webp",
    galleryImages: ["/illustrations/regions/northeast.webp"],
    latitude: 25.5788,
    longitude: 91.8933,
    bestSeason: "October – April",
    bestMonths: ["October", "November", "December", "January", "February", "March", "April"],
    recommendedDays: 5,
    avgDailyCostLow: 2100,
    avgDailyCostMid: 4600,
    avgDailyCostHigh: 10500,
    currency: "INR",
    categories: ["Nature", "Adventure", "Hidden gems", "Road trips", "Wildlife"],
    tags: ["Clouds", "Waterfalls", "Nature"],
    topAttractions: [
      { name: "Double Decker Root Bridge", category: "Hidden gems", description: "Generations-old living rubber-fig footbridge in Nongriat." },
      { name: "Laitlum Canyon Overlook", category: "Mountains", description: "Cloud-washed amphitheatre overlooking deep Khasi gorges." },
      { name: "Mawphlang Sacred Grove", category: "Culture", description: "Protected ancestral broadleaf forest rich in folklore." },
    ],
    transportOptions: [
      { mode: "Car", note: "Scenic ascent up NH-6 from Guwahati railway hub / airport (~3 hrs)." },
    ],
    accommodationTips: [
      { tier: "Standard", note: "Community-run bamboo cottages in Sohra & Mawlynnong." },
    ],
    localFood: [
      { name: "Jadoh", note: "Aromatic spiced Khasi short-grain red rice preparation." },
      { name: "Lakadong Turmeric Tea", note: "Warm golden single-origin Jaintia Hills infusion." },
    ],
    nearbyDestinations: ["Cherrapunji", "Kaziranga", "Tawang"],
    accessibilityScore: 3,
    popularityScore: 91,
    isFeatured: true,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Vintage Gouache Illustration · Est. Ranges",
  },
  {
    id: "curated-kashmir",
    slug: "kashmir-srinagar",
    name: "Kashmir & Srinagar",
    country: "India",
    state: "Jammu & Kashmir",
    city: "Srinagar",
    regionSubtitle: "Kashmir — Paradise in the Mountains",
    summary: "Carved walnut shikaras on Dal Lake, terraced Mughal gardens, and saffron autumn chinar avenues.",
    description:
      "Surrounded by snow-crowned Pir Panjal ridges, Srinagar glows in cedar houseboat craftsmanship, terraced Nishat Bagh gardens, artisan papier-mâché ateliers, and alpine meadows toward Pahalgam and Gulmarg.",
    coverImage: "/illustrations/regions/himachal.webp",
    galleryImages: ["/illustrations/regions/himachal.webp"],
    latitude: 34.0837,
    longitude: 74.7973,
    bestSeason: "April – October",
    bestMonths: ["April", "May", "June", "July", "September", "October"],
    recommendedDays: 5,
    avgDailyCostLow: 2500,
    avgDailyCostMid: 6000,
    avgDailyCostHigh: 16000,
    currency: "INR",
    categories: ["Mountains", "Nature", "Heritage", "Photography", "Relaxation"],
    tags: ["Lakes", "Himalayas", "Heritage"],
    topAttractions: [
      { name: "Nigeen & Dal Lake Shikaras", category: "Relaxation", description: "Handcrafted cedar boat glides past floating lotus gardens." },
      { name: "Shalimar & Nishat Gardens", category: "Heritage", description: "Chinar-shaded terraced Mughal fountains facing high peaks." },
      { name: "Betaab Valley Loop", category: "Nature", description: "Glacial Lidder streams bordered by emerald pine forests." },
    ],
    transportOptions: [
      { mode: "Flight", note: "Direct domestic flights into Srinagar (SXR) or mountain drives." },
    ],
    accommodationTips: [
      { tier: "Standard", note: "Carved cedar houseboats anchored along peaceful Nigeen Lake." },
    ],
    localFood: [
      { name: "Kahwa", note: "Steaming green tea brewed with saffron strands, cardamom, and almonds." },
      { name: "Nadru Yakhni", note: "Tender Kashmiri lotus stems simmered in mild fennel yogurt gravy." },
    ],
    nearbyDestinations: ["Pahalgam", "Gulmarg", "Sonamarg"],
    accessibilityScore: 3,
    popularityScore: 93,
    isFeatured: true,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Vintage Gouache Illustration · Est. Ranges",
  },
  {
    id: "curated-kyoto",
    slug: "kyoto-japan",
    name: "Kyoto",
    country: "Japan",
    state: "Kansai",
    city: "Kyoto",
    regionSubtitle: "International Heritage",
    summary: "Ancient cedar shrines, bamboo groves, wooden machiya lanes, and tranquil tea houses.",
    description:
      "Japan's cultural heartland pairs over a thousand wooden temples and vermilion mountain shrines with calm riverside stone paths and timeless seasonal hospitality.",
    coverImage: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [],
    latitude: 35.0116,
    longitude: 135.7681,
    bestSeason: "March – May, October – November",
    bestMonths: ["March", "April", "May", "October", "November"],
    recommendedDays: 5,
    avgDailyCostLow: 6500,
    avgDailyCostMid: 12500,
    avgDailyCostHigh: 26000,
    currency: "INR",
    categories: ["Culture", "Heritage", "Photography", "Food trails", "Spiritual journeys"],
    tags: ["International", "Temples", "Architecture"],
    topAttractions: [
      { name: "Fushimi Inari Taisha", category: "Spiritual journeys", description: "Vermilion torii mountain forest path." },
      { name: "Arashiyama Bamboo Grove", category: "Nature", description: "Towering green bamboo corridor beside river boats." },
    ],
    transportOptions: [{ mode: "Train", note: "Shinkansen & ICOCA city transit." }],
    accommodationTips: [{ tier: "Standard", note: "Machiya townhouses in Nakagyo." }],
    localFood: [{ name: "Matcha & Kaiseki", note: "Ceremonial Uji tea and seasonal dining." }],
    nearbyDestinations: ["Nara", "Osaka"],
    accessibilityScore: 5,
    popularityScore: 90,
    isFeatured: false,
    isIndian: false,
    isTrending: false,
    dataSourceLabel: "Curated International Guide",
  },
];

function enrichDestinationArtwork(dest) {
  if (!dest) return null;
  if (dest.isIndian || String(dest.country || "").toLowerCase() === "india") {
    const theme = getRegionalTheme(`${dest.name} ${dest.state || ""}`);
    const hasLocalCover = String(dest.coverImage || "").startsWith("/illustrations/");
    return {
      ...dest,
      coverImage: hasLocalCover ? dest.coverImage : theme.illustration,
      regionSubtitle: dest.regionSubtitle || theme.label,
      dataSourceLabel: dest.dataSourceLabel || "Vintage Gouache Illustration · Est. Ranges",
    };
  }
  return dest;
}

export async function getDestinationsSafe() {
  try {
    const items = await prisma.destination.findMany({
      orderBy: [{ isFeatured: "desc" }, { popularityScore: "desc" }],
    });
    if (items.length > 0) {
      const dbSlugs = new Set(items.map((d) => d.slug));
      const merged = [
        ...items.map((d) =>
          enrichDestinationArtwork({
            ...d,
            avgDailyCostLow: Number(d.avgDailyCostLow),
            avgDailyCostMid: Number(d.avgDailyCostMid),
            avgDailyCostHigh: Number(d.avgDailyCostHigh),
          })
        ),
        ...CURATED_DESTINATIONS_FALLBACK.filter((c) => !dbSlugs.has(c.slug)),
      ];
      return merged;
    }
  } catch {
    // Database not yet migrated/seeded; serve clearly labelled editorial fallback list
  }
  return CURATED_DESTINATIONS_FALLBACK;
}

export async function getDestinationBySlugSafe(slug) {
  try {
    const found = await prisma.destination.findUnique({ where: { slug } });
    if (found) {
      return enrichDestinationArtwork({
        ...found,
        avgDailyCostLow: Number(found.avgDailyCostLow),
        avgDailyCostMid: Number(found.avgDailyCostMid),
        avgDailyCostHigh: Number(found.avgDailyCostHigh),
      });
    }
  } catch {
    // Fallback below
  }
  return CURATED_DESTINATIONS_FALLBACK.find((d) => d.slug === slug) || null;
}
