import { prisma } from "@/lib/db";

/**
 * Curated fallback dataset used only when the database is empty or unreachable
 * (e.g., static build pre-rendering before DB migration/seeding).
 */
export const CURATED_DESTINATIONS_FALLBACK = [
  {
    id: "curated-manali",
    slug: "manali-himachal-pradesh",
    name: "Manali",
    country: "India",
    state: "Himachal Pradesh",
    city: "Manali",
    summary: "Snow-dusted Himalayan valleys, pine forests, river cafés, and high-altitude mountain passes.",
    description:
      "Nestled in the Kullu Valley along the Beas River, Manali blends adventure sports in Solang Valley, calm cedar forests in Old Manali, hot springs in Vashisht, and gateway access to the Atal Tunnel and Lahaul.",
    coverImage: "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1200&q=80",
    ],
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
      { name: "Solang Valley", category: "Adventure", description: "Paragliding, cable car, and snow activities." },
      { name: "Hadimba Devi Temple", category: "Culture", description: "16th-century cedar pagoda temple." },
      { name: "Atal Tunnel & Sissu", category: "Mountains", description: "Scenic drive into Lahaul Valley." },
    ],
    transportOptions: [
      { mode: "Bus", note: "Overnight Volvo buses from Delhi (~12 hrs)." },
      { mode: "Rental scooter", note: "Flexible for Old Manali and Vashisht loops." },
    ],
    accommodationTips: [
      { tier: "Budget", note: "Hostels in Old Manali." },
      { tier: "Standard", note: "Mountain cottages along Log Huts Road." },
    ],
    localFood: [
      { name: "Siddu", note: "Steamed stuffed Himachali bread served with ghee." },
      { name: "Himalayan Trout", note: "Fresh pan-seared river trout." },
    ],
    accessibilityScore: 3,
    popularityScore: 95,
    isFeatured: true,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Demo Curated Data",
  },
  {
    id: "curated-jaipur",
    slug: "jaipur-rajasthan",
    name: "Jaipur",
    country: "India",
    state: "Rajasthan",
    city: "Jaipur",
    summary: "The Pink City of sandstone palaces, hilltop forts, vibrant bazaars, and royal heritage.",
    description:
      "Rajasthan's capital offers monumental Rajput architecture from Amber Fort and Hawa Mahal to astronomical marvels at Jantar Mantar, paired with bustling jewelry, textile, and street food lanes.",
    coverImage: "https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=1200&q=80",
    ],
    latitude: 26.9124,
    longitude: 75.7873,
    bestSeason: "October – March",
    bestMonths: ["October", "November", "December", "January", "February", "March"],
    recommendedDays: 4,
    avgDailyCostLow: 2000,
    avgDailyCostMid: 4800,
    avgDailyCostHigh: 14000,
    currency: "INR",
    categories: ["History", "Culture", "Photography", "Shopping", "Local food"],
    tags: ["Heritage", "Family-friendly", "Weekend getaway"],
    topAttractions: [
      { name: "Amber Fort", category: "History", description: "Hilltop marble and sandstone fortress." },
      { name: "Hawa Mahal", category: "Photography", description: "Iconic 953-window honeycomb facade." },
      { name: "City Palace & Jantar Mantar", category: "Culture", description: "Royal museum and UNESCO observatory." },
    ],
    transportOptions: [
      { mode: "Train", note: "Fast rail connections from New Delhi (~4.5 hrs)." },
      { mode: "Public transportation", note: "Jaipur Metro and app cabs." },
    ],
    accommodationTips: [
      { tier: "Standard", note: "Restored courtyard havelis." },
      { tier: "Luxury", note: "Palace hotels in Civil Lines." },
    ],
    localFood: [
      { name: "Dal Baati Churma", note: "Traditional Rajasthani baked wheat balls and lentils." },
      { name: "Pyaaz Kachori", note: "Crispy spiced onion breakfast pastry." },
    ],
    accessibilityScore: 4,
    popularityScore: 93,
    isFeatured: true,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Demo Curated Data",
  },
  {
    id: "curated-goa",
    slug: "goa-india",
    name: "Goa",
    country: "India",
    state: "Goa",
    city: "Panaji",
    summary: "Golden Arabian Sea coastlines, Portuguese-era Latin quarters, spice plantations, and coastal seafood.",
    description:
      "Whether chasing quiet coves in Agonda and Palolem in South Goa or exploring Fontainhas, Chapora Fort, and lively beach cafés in the north, Goa delivers effortless coastal balance.",
    coverImage: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [],
    latitude: 15.2993,
    longitude: 74.124,
    bestSeason: "November – February",
    bestMonths: ["November", "December", "January", "February"],
    recommendedDays: 5,
    avgDailyCostLow: 2200,
    avgDailyCostMid: 5200,
    avgDailyCostHigh: 13000,
    currency: "INR",
    categories: ["Beaches", "Relaxation", "Nightlife", "Local food", "Culture"],
    tags: ["Romantic", "Friends", "Beach"],
    topAttractions: [
      { name: "Fontainhas Quarter", category: "Culture", description: "Colorful Portuguese-era streets in Panaji." },
      { name: "Palolem & Agonda", category: "Beaches", description: "Calm crescent bays in South Goa." },
    ],
    transportOptions: [{ mode: "Flight", note: "GOI & GOX airports." }],
    accommodationTips: [{ tier: "Standard", note: "Boutique beach cottages." }],
    localFood: [{ name: "Goan Fish Curry", note: "Tangy coconut-kokum coastal curry." }],
    accessibilityScore: 4,
    popularityScore: 96,
    isFeatured: true,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Demo Curated Data",
  },
  {
    id: "curated-kyoto",
    slug: "kyoto-japan",
    name: "Kyoto",
    country: "Japan",
    state: "Kansai",
    city: "Kyoto",
    summary: "Ancient cedar shrines, bamboo groves, wooden machiya lanes, and refined seasonal kaiseki cuisine.",
    description:
      "Japan's cultural heartland balances over a thousand Buddhist temples and Shinto shrines—including Fushimi Inari, Kiyomizu-dera, and Arashiyama—with tranquil tea houses and riverside walks.",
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
    categories: ["Culture", "History", "Photography", "Local food", "Religious places"],
    tags: ["International", "Temples", "Architecture"],
    topAttractions: [
      { name: "Fushimi Inari Taisha", category: "Religious places", description: "Vermilion torii mountain trail." },
      { name: "Arashiyama Bamboo Grove", category: "Nature", description: "Iconic bamboo forest path." },
    ],
    transportOptions: [{ mode: "Train", note: "Shinkansen & ICOCA city transit." }],
    accommodationTips: [{ tier: "Standard", note: "Machiya stays in Nakagyo." }],
    localFood: [{ name: "Matcha & Kaiseki", note: "Ceremonial Uji tea and seasonal dining." }],
    accessibilityScore: 5,
    popularityScore: 97,
    isFeatured: true,
    isIndian: false,
    isTrending: true,
    dataSourceLabel: "Demo Curated Data",
  },
  {
    id: "curated-bali",
    slug: "bali-indonesia",
    name: "Bali",
    country: "Indonesia",
    state: "Bali",
    city: "Ubud",
    summary: "Terraced emerald rice paddies, volcanic peaks, clifftop sea temples, and warm tropical hospitality.",
    description:
      "From Ubud's artistic jungle heartland and Tegallalang terraces to Uluwatu's limestone cliffs and Nusa Penida's turquoise coves, Bali blends wellness, adventure, and culture.",
    coverImage: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [],
    latitude: -8.5069,
    longitude: 115.2625,
    bestSeason: "April – October",
    bestMonths: ["April", "May", "June", "July", "August", "September", "October"],
    recommendedDays: 6,
    avgDailyCostLow: 3800,
    avgDailyCostMid: 7800,
    avgDailyCostHigh: 19000,
    currency: "INR",
    categories: ["Beaches", "Nature", "Relaxation", "Culture", "Adventure"],
    tags: ["International", "Romantic", "Island"],
    topAttractions: [
      { name: "Tegallalang Rice Terraces", category: "Nature", description: "Tiered green rice landscapes." },
      { name: "Uluwatu Temple", category: "Culture", description: "Ocean cliffside sea temple." },
    ],
    transportOptions: [{ mode: "Flight", note: "DPS Airport in Denpasar." }],
    accommodationTips: [{ tier: "Standard", note: "Jungle pool villas in Ubud." }],
    localFood: [{ name: "Nasi Campur", note: "Spiced Balinese rice platter." }],
    accessibilityScore: 3,
    popularityScore: 95,
    isFeatured: true,
    isIndian: false,
    isTrending: true,
    dataSourceLabel: "Demo Curated Data",
  },
  {
    id: "curated-interlaken",
    slug: "interlaken-switzerland",
    name: "Interlaken",
    country: "Switzerland",
    state: "Bernese Oberland",
    city: "Interlaken",
    summary: "Glacial turquoise lakes framed by the Eiger, Mönch, and Jungfrau Alpine summits.",
    description:
      "Positioned between Lake Thun and Lake Brienz, Interlaken is Switzerland's scenic rail and outdoor base for Lauterbrunnen waterfalls, Grindelwald ridges, and Jungfraujoch.",
    coverImage: "https://images.unsplash.com/photo-1530122037265-a5f1f91d3b99?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [],
    latitude: 46.6863,
    longitude: 7.8632,
    bestSeason: "June – September, December – March",
    bestMonths: ["June", "July", "August", "September", "December", "January", "February"],
    recommendedDays: 5,
    avgDailyCostLow: 11500,
    avgDailyCostMid: 21000,
    avgDailyCostHigh: 38000,
    currency: "INR",
    categories: ["Mountains", "Adventure", "Nature", "Photography"],
    tags: ["International", "Family-friendly", "Alps"],
    topAttractions: [
      { name: "Lauterbrunnen Valley", category: "Nature", description: "72 glacial cliff waterfalls." },
      { name: "Harder Kulm", category: "Photography", description: "Two-lake alpine panorama." },
    ],
    transportOptions: [{ mode: "Train", note: "Direct Swiss Federal Railway (SBB) trains." }],
    accommodationTips: [{ tier: "Standard", note: "Alpine chalet hotels near Lake Brienz." }],
    localFood: [{ name: "Swiss Rösti & Fondue", note: "Crisp golden potato rösti and alpine cheese." }],
    accessibilityScore: 5,
    popularityScore: 91,
    isFeatured: true,
    isIndian: false,
    isTrending: false,
    dataSourceLabel: "Demo Curated Data",
  },
];

export async function getDestinationsSafe() {
  try {
    const items = await prisma.destination.findMany({
      orderBy: [{ isFeatured: "desc" }, { popularityScore: "desc" }],
    });
    if (items.length > 0) {
      return items.map((d) => ({
        ...d,
        avgDailyCostLow: Number(d.avgDailyCostLow),
        avgDailyCostMid: Number(d.avgDailyCostMid),
        avgDailyCostHigh: Number(d.avgDailyCostHigh),
      }));
    }
  } catch {
    // Database not yet migrated/seeded; serve clearly labelled demo curated list
  }
  return CURATED_DESTINATIONS_FALLBACK;
}

export async function getDestinationBySlugSafe(slug) {
  try {
    const found = await prisma.destination.findUnique({ where: { slug } });
    if (found) {
      return {
        ...found,
        avgDailyCostLow: Number(found.avgDailyCostLow),
        avgDailyCostMid: Number(found.avgDailyCostMid),
        avgDailyCostHigh: Number(found.avgDailyCostHigh),
      };
    }
  } catch {
    // Fallback below
  }
  return CURATED_DESTINATIONS_FALLBACK.find((d) => d.slug === slug) || null;
}
