const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const { demoPasswordFor } = require("../src/lib/demo-accounts.cjs");

const prisma = new PrismaClient();

const DESTINATIONS = [
  {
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
      "https://images.unsplash.com/photo-1593181629936-11c609b8db9b?auto=format&fit=crop&w=1200&q=80",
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
    tags: ["Weekend getaway", "Budget-friendly", "Snow", "Himalayas", "Trekking"],
    topAttractions: [
      { name: "Solang Valley", category: "Adventure", description: "Paragliding, cable car, and snow activities." },
      { name: "Hadimba Devi Temple", category: "Culture", description: "16th-century cedar pagoda temple in Dhungri forest." },
      { name: "Old Manali & Manu Temple", category: "Local food", description: "Riverside cafés, artisan bakeries, and village trails." },
      { name: "Atal Tunnel & Sissu", category: "Mountains", description: "High-altitude engineering marvel opening to Lahaul Valley." },
    ],
    transportOptions: [
      { mode: "Bus", note: "Overnight Volvo buses from Delhi & Chandigarh (~12 hrs from Delhi)." },
      { mode: "Flight", note: "Bhuntar Airport (Kullu) ~50 km away with regional flights." },
      { mode: "Rental scooter", note: "Ideal for Old Manali, Vashisht, and Solang day trips." },
    ],
    accommodationTips: [
      { tier: "Budget", note: "Backpacker hostels in Old Manali and Vashisht." },
      { tier: "Standard", note: "Boutique mountain cottages along Log Huts Road." },
      { tier: "Luxury", note: "Himalayan spa resorts along Naggar Road." },
    ],
    localFood: [
      { name: "Siddu", note: "Steamed wheat bread stuffed with walnut/poppy paste and served with ghee." },
      { name: "Himalayan Trout", note: "Pan-seared river trout from the Beas valley." },
      { name: "Dham", note: "Traditional Himachali festive thali." },
    ],
    accessibilityScore: 3,
    popularityScore: 95,
    isFeatured: true,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Curated Editorial Guide (Demo Data)",
  },
  {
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
      "https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=1200&q=80",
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
    tags: ["Heritage", "Family-friendly", "Weekend getaway", "Royal forts"],
    topAttractions: [
      { name: "Amber Fort", category: "History", description: "Hilltop marble and sandstone fortress overlooking Maota Lake." },
      { name: "Hawa Mahal", category: "Photography", description: "Iconic 953-window honeycomb facade in the old walled city." },
      { name: "City Palace & Jantar Mantar", category: "Culture", description: "Royal courtyard museums and UNESCO astronomical observatory." },
      { name: "Nahargarh Fort", category: "Photography", description: "Panoramic sunset views above the Pink City." },
    ],
    transportOptions: [
      { mode: "Train", note: "Shatabdi & Vande Bharat connections from Delhi (~4.5 hrs)." },
      { mode: "Flight", note: "Jaipur International Airport (JAI) with domestic and global links." },
      { mode: "Public transportation", note: "Jaipur Metro plus app-based cabs and auto-rickshaws." },
    ],
    accommodationTips: [
      { tier: "Budget", note: "Heritage hostels near MI Road and Bani Park." },
      { tier: "Standard", note: "Restored havelis with courtyard dining." },
      { tier: "Luxury", note: "Palace hotels in Rambagh and Civil Lines." },
    ],
    localFood: [
      { name: "Dal Baati Churma", note: "Signature Rajasthani baked wheat balls with spiced lentils." },
      { name: "Pyaaz Kachori", note: "Crispy spiced onion pastry served hot at breakfast." },
      { name: "Ghevar", note: "Honeycomb festive dessert topped with saffron cream." },
    ],
    accessibilityScore: 4,
    popularityScore: 93,
    isFeatured: true,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Curated Editorial Guide (Demo Data)",
  },
  {
    slug: "goa-india",
    name: "Goa",
    country: "India",
    state: "Goa",
    city: "Panaji",
    summary: "Golden Arabian Sea coastlines, Portuguese-era Latin quarters, spice plantations, and coastal seafood.",
    description:
      "Whether chasing quiet coves in Agonda and Palolem in South Goa or exploring Fontainhas, Chapora Fort, and lively beach cafés in the north, Goa delivers effortless coastal balance.",
    coverImage: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1200&q=80",
    ],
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
    tags: ["Beach", "Friends", "Romantic", "Coastal road trip"],
    topAttractions: [
      { name: "Fontainhas Latin Quarter", category: "Culture", description: "Colorful Portuguese-era streets and heritage bakeries in Panaji." },
      { name: "Palolem & Agonda Beaches", category: "Beaches", description: "Crescent bays ideal for kayaking and calm sunsets." },
      { name: "Basilica of Bom Jesus", category: "History", description: "UNESCO Baroque landmark in Old Goa." },
      { name: "Dudhsagar Falls", category: "Nature", description: "Four-tiered waterfall on the Goa-Karnataka border." },
    ],
    transportOptions: [
      { mode: "Flight", note: "GOI (Dabolim) and GOX (Mopa) airports serve South and North Goa." },
      { mode: "Rental scooter", note: "Most flexible way to hop between beaches and villages." },
    ],
    accommodationTips: [
      { tier: "Budget", note: "Hostels and guesthouses in Anjuna, Vagator, and Palolem." },
      { tier: "Standard", note: "Boutique beach cottages in Ashwem and Colva." },
      { tier: "Luxury", note: "Beachfront resorts in South Goa (Cavelossim, Benaulim)." },
    ],
    localFood: [
      { name: "Goan Fish Curry & Rice", note: "Tangy coconut-kokum curry with fresh catch." },
      { name: "Bebinca", note: "Traditional layered coconut milk dessert." },
      { name: "Poi Bread & Ros Omelette", note: "Iconic Goan street breakfast and late-evening staple." },
    ],
    accessibilityScore: 4,
    popularityScore: 96,
    isFeatured: true,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Curated Editorial Guide (Demo Data)",
  },
  {
    slug: "rishikesh-uttarakhand",
    name: "Rishikesh",
    country: "India",
    state: "Uttarakhand",
    city: "Rishikesh",
    summary: "Himalayan foothills, emerald Ganges rapids, suspension bridges, yoga ashrams, and evening Ganga Aarti.",
    description:
      "Perched where the sacred Ganga leaves the Shivalik mountains, Rishikesh pairs white-water rafting and forest waterfalls with serene river ghats and mindful retreats.",
    coverImage: "https://images.unsplash.com/photo-1589793907316-f94025b46850?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1589793907316-f94025b46850?auto=format&fit=crop&w=1200&q=80",
    ],
    latitude: 30.0869,
    longitude: 78.2676,
    bestSeason: "September – November, February – May",
    bestMonths: ["February", "March", "April", "September", "October", "November"],
    recommendedDays: 3,
    avgDailyCostLow: 1500,
    avgDailyCostMid: 3600,
    avgDailyCostHigh: 8500,
    currency: "INR",
    categories: ["Adventure", "Religious places", "Relaxation", "Nature"],
    tags: ["Weekend getaway", "Budget-friendly", "River rafting", "Spiritual"],
    topAttractions: [
      { name: "Triveni Ghat Ganga Aarti", category: "Religious places", description: "Evening river lamps and devotional music." },
      { name: "Shivpuri Rafting Stretch", category: "Adventure", description: "16 km Grade II–III rapids down to Laxman Jhula." },
      { name: "Neer Garh Waterfall", category: "Nature", description: "Multi-tiered forest waterfall hike above Tapovan." },
    ],
    transportOptions: [
      { mode: "Flight", note: "Jolly Grant Airport (Dehradun) ~20 km from Tapovan." },
      { mode: "Train", note: "Yog Nagari Rishikesh & Haridwar railheads." },
    ],
    accommodationTips: [
      { tier: "Budget", note: "Riverside hostels in Tapovan." },
      { tier: "Standard", note: "Yoga retreat guesthouses near Ram Jhula." },
      { tier: "Luxury", note: "Himalayan wellness resorts in Narendra Nagar & Shivpuri." },
    ],
    localFood: [
      { name: "Aloo Poori & Chole", note: "Classic ghat-side vegetarian breakfast." },
      { name: "Herbal Ayurvedic Teas", note: "Served at Tapovan hillside cafés." },
    ],
    accessibilityScore: 3,
    popularityScore: 89,
    isFeatured: false,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Curated Editorial Guide (Demo Data)",
  },
  {
    slug: "munnar-kerala",
    name: "Munnar",
    country: "India",
    state: "Kerala",
    city: "Munnar",
    summary: "Rolling emerald tea plantations, misty Western Ghats peaks, and cool highland spice estates.",
    description:
      "At 1,600 meters in Kerala's Idukki district, Munnar surrounds travelers with sculpted tea terraces, Eravikulam National Park, Mattupetty Dam, and fragrant cardamom hills.",
    coverImage: "https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=1200&q=80",
    ],
    latitude: 10.0889,
    longitude: 77.0595,
    bestSeason: "September – March",
    bestMonths: ["September", "October", "November", "December", "January", "February", "March"],
    recommendedDays: 4,
    avgDailyCostLow: 1900,
    avgDailyCostMid: 4500,
    avgDailyCostHigh: 10500,
    currency: "INR",
    categories: ["Nature", "Mountains", "Wildlife", "Relaxation", "Photography"],
    tags: ["Romantic", "Family-friendly", "Hidden gems", "Tea gardens"],
    topAttractions: [
      { name: "Eravikulam National Park", category: "Wildlife", description: "Home to endangered Nilgiri Tahr and Anamudi views." },
      { name: "Kolukkumalai Tea Estate", category: "Nature", description: "World's highest orthodox tea plantation at sunrise." },
      { name: "Tea Museum (KDHP)", category: "Culture", description: "History of Kerala highland tea processing." },
    ],
    transportOptions: [
      { mode: "Flight", note: "Cochin International Airport (COK) ~110 km scenic drive." },
      { mode: "Car", note: "Winding ghat roads with viewpoint stops at Cheeyappara Falls." },
    ],
    accommodationTips: [
      { tier: "Budget", note: "Homestays in Chithirapuram and Pallivasal." },
      { tier: "Standard", note: "Tea-estate cottages overlooking misty valleys." },
    ],
    localFood: [
      { name: "Appam & Vegetable Stew", note: "Lacy fermented rice pancakes with coconut milk stew." },
      { name: "Kerala Puttu & Kadala", note: "Steamed rice cylinders with spiced black chickpeas." },
    ],
    accessibilityScore: 3,
    popularityScore: 88,
    isFeatured: false,
    isIndian: true,
    isTrending: false,
    dataSourceLabel: "Curated Editorial Guide (Demo Data)",
  },
  {
    slug: "kyoto-japan",
    name: "Kyoto",
    country: "Japan",
    state: "Kansai",
    city: "Kyoto",
    summary: "Ancient cedar shrines, bamboo groves, wooden machiya lanes, and refined seasonal kaiseki cuisine.",
    description:
      "Japan's cultural heartland balances over a thousand Buddhist temples and Shinto shrines—including Fushimi Inari, Kiyomizu-dera, and Arashiyama—with tranquil tea houses and riverside walks along the Kamogawa.",
    coverImage: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=80",
    ],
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
    tags: ["International", "Cherry blossoms", "Autumn foliage", "Architecture"],
    topAttractions: [
      { name: "Fushimi Inari Taisha", category: "Religious places", description: "Thousands of vermilion torii gates winding up Mount Inari." },
      { name: "Arashiyama Bamboo Grove", category: "Nature", description: "Towering bamboo path and Tenryu-ji Zen gardens." },
      { name: "Kiyomizu-dera & Higashiyama", category: "History", description: "Wooden hillside temple and preserved stone alleys." },
      { name: "Nishiki Market", category: "Local food", description: "Five-block covered culinary arcade." },
    ],
    transportOptions: [
      { mode: "Train", note: "Shinkansen (~2h 15m from Tokyo) and Haruka Express from Kansai Airport." },
      { mode: "Public transportation", note: "ICOCA transit card works seamlessly on Kyoto subways and buses." },
    ],
    accommodationTips: [
      { tier: "Budget", note: "Modern capsule hotels and guesthouses near Kyoto Station." },
      { tier: "Standard", note: "Boutique machiya stays in Nakagyo and Gion." },
      { tier: "Luxury", note: "Traditional ryokans with private onsen and kaiseki dinner." },
    ],
    localFood: [
      { name: "Matcha Sweets & Uji Tea", note: "Stone-ground ceremonial matcha parfaits and wagashi." },
      { name: "Yudofu & Kyoto Ramen", note: "Silky tofu hot pot in Nanzen-ji and rich broth bowls." },
    ],
    accessibilityScore: 5,
    popularityScore: 97,
    isFeatured: true,
    isIndian: false,
    isTrending: true,
    dataSourceLabel: "Curated Editorial Guide (Demo Data)",
  },
  {
    slug: "bali-indonesia",
    name: "Bali",
    country: "Indonesia",
    state: "Bali",
    city: "Ubud",
    summary: "Terraced emerald rice paddies, volcanic peaks, clifftop sea temples, and warm tropical hospitality.",
    description:
      "From Ubud's artistic jungle heartland and Tegallalang terraces to Uluwatu's limestone cliffs and Nusa Penida's turquoise coves, Bali blends wellness, adventure, and culture.",
    coverImage: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80",
    ],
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
    tags: ["International", "Romantic", "Budget-friendly international", "Island"],
    topAttractions: [
      { name: "Tegallalang Rice Terraces", category: "Nature", description: "Iconic tiered subak irrigation rice landscapes north of Ubud." },
      { name: "Uluwatu Temple", category: "Culture", description: "Clifftop sea temple overlooking Indian Ocean swells." },
      { name: "Mount Batur Sunrise Trek", category: "Adventure", description: "Early-morning volcano rim climb above Lake Batur." },
    ],
    transportOptions: [
      { mode: "Flight", note: "Ngurah Rai International Airport (DPS) in Denpasar." },
      { mode: "Car", note: "Private day drivers are affordable and stress-free between regions." },
    ],
    accommodationTips: [
      { tier: "Budget", note: "Garden homestays in Ubud and Canggu." },
      { tier: "Standard", note: "Jungle pool villas in Ubud." },
      { tier: "Luxury", note: "Cliffside oceanfront resorts in Uluwatu and Nusa Dua." },
    ],
    localFood: [
      { name: "Nasi Campur", note: "Fragrant rice platter with satay, tempeh, and sambal." },
      { name: "Balinese Smoothie Bowls", note: "Tropical dragonfruit and mango bowls in Ubud cafés." },
    ],
    accessibilityScore: 3,
    popularityScore: 95,
    isFeatured: true,
    isIndian: false,
    isTrending: true,
    dataSourceLabel: "Curated Editorial Guide (Demo Data)",
  },
  {
    slug: "interlaken-switzerland",
    name: "Interlaken",
    country: "Switzerland",
    state: "Bernese Oberland",
    city: "Interlaken",
    summary: "Glacial turquoise lakes framed by the Eiger, Mönch, and Jungfrau Alpine summits.",
    description:
      "Positioned between Lake Thun and Lake Brienz, Interlaken is Switzerland's scenic rail and outdoor base for Lauterbrunnen waterfalls, Grindelwald ridges, and Jungfraujoch.",
    coverImage: "https://images.unsplash.com/photo-1530122037265-a5f1f91d3b99?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1530122037265-a5f1f91d3b99?auto=format&fit=crop&w=1200&q=80",
    ],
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
    tags: ["International", "Alps", "Scenic rail", "Family-friendly"],
    topAttractions: [
      { name: "Lauterbrunnen Valley", category: "Nature", description: "72 cliff waterfalls including Staubbach and Trümmelbach Falls." },
      { name: "Harder Kulm", category: "Photography", description: "Funicular viewpoint overlooking both lakes and Jungfrau peaks." },
      { name: "Grindelwald First", category: "Adventure", description: "Cliff walk, alpine lakes, and mountain cable cars." },
    ],
    transportOptions: [
      { mode: "Train", note: "Direct Swiss Federal Railway (SBB) trains from Zurich and Geneva." },
    ],
    accommodationTips: [
      { tier: "Budget", note: "Alpine hostels in Interlaken Ost or Lauterbrunnen." },
      { tier: "Standard", note: "Wooden chalet hotels near Lake Brienz." },
    ],
    localFood: [
      { name: "Swiss Rösti & Fondue", note: "Crisp golden potato rösti and alpine melted cheese." },
    ],
    accessibilityScore: 5,
    popularityScore: 91,
    isFeatured: true,
    isIndian: false,
    isTrending: false,
    dataSourceLabel: "Curated Editorial Guide (Demo Data)",
  },
  {
    slug: "lisbon-portugal",
    name: "Lisbon",
    country: "Portugal",
    state: "Lisbon",
    city: "Lisbon",
    summary: "Sunlit terracotta rooftops, vintage yellow trams, tiled facades, and Atlantic cliffside day trips.",
    description:
      "Lisbon unfolds across seven coastal hills where historic Alfama alleys, miradouro viewpoints, pastel de nata bakeries, and fairy-tale palaces in nearby Sintra create an inviting European escape.",
    coverImage: "https://images.unsplash.com/photo-1585208798174-6cedd86e019a?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1585208798174-6cedd86e019a?auto=format&fit=crop&w=1200&q=80",
    ],
    latitude: 38.7223,
    longitude: -9.1393,
    bestSeason: "April – June, September – October",
    bestMonths: ["April", "May", "June", "September", "October"],
    recommendedDays: 4,
    avgDailyCostLow: 5500,
    avgDailyCostMid: 10500,
    avgDailyCostHigh: 21000,
    currency: "INR",
    categories: ["Culture", "History", "Local food", "Photography", "Hidden gems"],
    tags: ["International", "Europe", "Walkable", "Coastal"],
    topAttractions: [
      { name: "Alfama & São Jorge Castle", category: "History", description: "Moorish-era hilltop quarter and panoramic river views." },
      { name: "Belém Tower & Jerónimos", category: "Culture", description: "Maritime heritage along the Tagus waterfront." },
      { name: "Sintra Day Trip", category: "Hidden gems", description: "Misty forest palaces 40 minutes away by train." },
    ],
    transportOptions: [
      { mode: "Public transportation", note: "Lisbon Metro, historic Tram 28, and suburban trains to Sintra/Cascais." },
    ],
    accommodationTips: [
      { tier: "Standard", note: "Boutique guesthouses in Chiado, Baixa, and Príncipe Real." },
    ],
    localFood: [
      { name: "Pastel de Nata", note: "Warm caramelized custard tarts dusted with cinnamon." },
      { name: "Bacalhau à Brás", note: "Classic Portuguese comfort dish with crispy potatoes and herbs." },
    ],
    accessibilityScore: 3,
    popularityScore: 87,
    isFeatured: false,
    isIndian: false,
    isTrending: true,
    dataSourceLabel: "Curated Editorial Guide (Demo Data)",
  },
  {
    slug: "udaipur-rajasthan",
    name: "Udaipur",
    country: "India",
    state: "Rajasthan",
    city: "Udaipur",
    summary: "Shimmering Aravalli lakes, white marble lakeside palaces, rooftop dining, and serene boat rides.",
    description:
      "Known as the City of Lakes, Udaipur wraps around Lake Pichola and Fateh Sagar Lake with ornate palaces, miniature art studios, and golden-hour views from Monsoon Palace.",
    coverImage: "https://images.unsplash.com/photo-1595658658481-d53d3f999875?auto=format&fit=crop&w=1200&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1595658658481-d53d3f999875?auto=format&fit=crop&w=1200&q=80",
    ],
    latitude: 24.5854,
    longitude: 73.7125,
    bestSeason: "September – March",
    bestMonths: ["September", "October", "November", "December", "January", "February", "March"],
    recommendedDays: 3,
    avgDailyCostLow: 2100,
    avgDailyCostMid: 5200,
    avgDailyCostHigh: 16000,
    currency: "INR",
    categories: ["Culture", "History", "Relaxation", "Photography"],
    tags: ["Romantic", "Weekend getaway", "Lakes", "Heritage"],
    topAttractions: [
      { name: "City Palace Udaipur", category: "History", description: "Sprawling lakeside palace complex and museum." },
      { name: "Lake Pichola Sunset Boat", category: "Relaxation", description: "Evening cruise past Jag Mandir and Lake Palace." },
      { name: "Sajjangarh Monsoon Palace", category: "Photography", description: "Hilltop Aravalli sunset viewpoint." },
    ],
    transportOptions: [
      { mode: "Flight", note: "Maharana Pratap Airport (UDR) ~22 km east." },
      { mode: "Train", note: "Udaipur City railway station connects overnight to Delhi & Jaipur." },
    ],
    accommodationTips: [
      { tier: "Standard", note: "Lakeside rooftop havelis in Lal Ghat and Chandpole." },
    ],
    localFood: [
      { name: "Mirchi Vada & Dal Baati", note: "Mewari spiced snacks and traditional thalis." },
    ],
    accessibilityScore: 4,
    popularityScore: 92,
    isFeatured: false,
    isIndian: true,
    isTrending: true,
    dataSourceLabel: "Curated Editorial Guide (Demo Data)",
  },
];

async function main() {
  console.log("Seeding TripCraft AI database...");

  const { INDIAN_DESTINATIONS_100, INDIAN_DESTINATION_SLUGS } = await import("./data/indian-destinations.js");

  const legacyDestinations = DESTINATIONS
    .filter((d) => !INDIAN_DESTINATION_SLUGS.has(d.slug))
    .map((d) => ({
      ...d,
      catalogTier: d.isIndian ? "LEGACY" : "GLOBAL",
    }));

  const allSeedDestinations = [...legacyDestinations, ...INDIAN_DESTINATIONS_100];
  const seededDestinations = [];
  for (const dest of allSeedDestinations) {
    const saved = await prisma.destination.upsert({
      where: { slug: dest.slug },
      update: dest,
      create: dest,
    });
    seededDestinations.push(saved);
  }

  const databaseUrl = process.env.DATABASE_URL;
  const localDatabase = databaseUrl &&
    ["localhost", "127.0.0.1", "[::1]"].includes(new URL(databaseUrl).hostname);
  if (process.env.NODE_ENV === "production" || !localDatabase) {
    console.log("Seeded " + seededDestinations.length + " destinations.");
    return;
  }

  const adminPasswordHash = await bcrypt.hash(demoPasswordFor("admin@tripcraft.ai"), 12);
  const demoPasswordHash = await bcrypt.hash(demoPasswordFor("alex@tripcraft.ai"), 12);

  const admin = await prisma.user.upsert({
    where: { email: "admin@tripcraft.ai" },
    update: {},
    create: {
      name: "TripCraft Admin",
      email: "admin@tripcraft.ai",
      passwordHash: adminPasswordHash,
      emailVerified: new Date(),
      role: "ADMIN",
      homeCity: "Bengaluru",
      preferredCurrency: "INR",
      travelInterests: ["Culture", "Mountains", "Local food"],
    },
  });

  const demoUser = await prisma.user.upsert({
    where: { email: "alex@tripcraft.ai" },
    update: {},
    create: {
      name: "Alex Rivera",
      email: "alex@tripcraft.ai",
      passwordHash: demoPasswordHash,
      emailVerified: new Date(),
      role: "USER",
      bio: "Slow traveler who loves scenic rail routes, mountain coffee shops, and local street food.",
      homeCity: "Mumbai",
      preferredCurrency: "INR",
      defaultBudget: 35000,
      travelInterests: ["Mountains", "Nature", "Local food", "Photography", "Hidden gems"],
      preferredTransport: ["TRAIN", "WALKING"],
      accommodationPrefs: ["STANDARD_HOTEL", "HOMESTAY"],
    },
  });

  // Seed initial wishlist items for demo user from the verified India-100 catalog
  const indianWishlistDefaults = seededDestinations.filter((d) => d.catalogTier === "INDIA_100").slice(0, 3);
  for (const dest of indianWishlistDefaults) {
    await prisma.wishlistItem.upsert({
      where: {
        userId_destinationId: {
          userId: demoUser.id,
          destinationId: dest.id,
        },
      },
      update: {},
      create: {
        userId: demoUser.id,
        destinationId: dest.id,
        category: dest.isIndian ? "India Bucket List" : "International",
        notes: `Want to visit during ${dest.bestSeason}`,
      },
    });
  }

  // Seed one sample trip if demo user has none
  const existingTrips = await prisma.trip.count({ where: { ownerId: demoUser.id } });
  if (existingTrips === 0) {
    const manali = seededDestinations.find((d) => d.slug === "manali-himachal-pradesh");
    const startDate = new Date();
    startDate.setDate(startDate.getDate() + 21);
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + 3);

    const trip = await prisma.trip.create({
      data: {
        title: "Autumn Escape to Manali",
        summary: "A balanced 4-day mountain itinerary blending Old Manali cedar trails, Solang Valley adventures, and local Himachali cuisine.",
        coverImage: manali?.coverImage,
        originName: "New Delhi, India",
        originLat: 28.6139,
        originLng: 77.209,
        destinationName: "Manali, Himachal Pradesh",
        destinationCountry: "India",
        destinationCity: "Manali",
        destinationLat: 32.2432,
        destinationLng: 77.1892,
        startDate,
        endDate,
        durationDays: 4,
        travellerType: "FRIENDS",
        adultsCount: 2,
        childrenCount: 0,
        totalBudget: 28000,
        estimatedTotalCost: 22400,
        currency: "INR",
        travelStyle: "STANDARD",
        interests: ["Mountains", "Nature", "Local food", "Adventure"],
        transportModes: ["BUS", "RENTAL_SCOOTER", "WALKING"],
        accommodationPrefs: ["HOMESTAY"],
        pace: "BALANCED",
        status: "UPCOMING",
        ownerId: demoUser.id,
        destinationId: manali?.id,
        packingList: [
          { item: "Layered fleece jacket", category: "Clothing", packed: false },
          { item: "Waterproof trekking shoes", category: "Footwear", packed: false },
          { item: "Power bank & offline maps", category: "Electronics", packed: true },
        ],
        travelTips: [
          "Book overnight Volvo buses early for front lower-deck seats.",
          "Carry light cash for local cafés and temple entries in Old Manali.",
        ],
        warnings: ["High-altitude passes like Rohtang require permits and depend on snow clearance."],
        assumptions: ["Activity and food costs are estimated averages in INR."],
        members: {
          create: {
            userId: demoUser.id,
            role: "OWNER",
          },
        },
        budgetCategories: {
          create: [
            { category: "TRANSPORTATION", allocatedAmount: 6500 },
            { category: "ACCOMMODATION", allocatedAmount: 8500 },
            { category: "FOOD", allocatedAmount: 5500 },
            { category: "ACTIVITIES", allocatedAmount: 5000 },
            { category: "MISCELLANEOUS", allocatedAmount: 2500 },
          ],
        },
      },
    });

    const day1Date = new Date(startDate);
    const day2Date = new Date(startDate);
    day2Date.setDate(day2Date.getDate() + 1);

    const day1 = await prisma.itineraryDay.create({
      data: {
        tripId: trip.id,
        dayNumber: 1,
        date: day1Date,
        title: "Arrival, Cedar Forests & Old Manali Cafés",
        description: "Settle in, stretch your legs in Dhungri cedar forest, and enjoy riverside dining.",
        estimatedCost: 5200,
        estimatedTravelTimeMin: 35,
        routeDistanceKm: 8.4,
        routeDurationMin: 28,
        activities: {
          create: [
            {
              tripId: trip.id,
              title: "Hadimba Devi Temple Walk",
              description: "Morning visit to the 16th-century wooden pagoda surrounded by tall deodar cedars.",
              activityType: "CULTURE",
              locationName: "Hadimba Temple Road, Manali",
              latitude: 32.2484,
              longitude: 77.1809,
              startTime: "09:30",
              endTime: "11:00",
              durationMinutes: 90,
              estimatedCost: 150,
              currency: "INR",
              costBasis: "Estimated entry & prasad",
              transportationMode: "WALKING",
              distanceFromPrevKm: 0,
              travelTimeFromPrevMin: 0,
              verificationStatus: "ESTIMATED",
              timeSlot: "MORNING",
              sortOrder: 0,
            },
            {
              tripId: trip.id,
              title: "Old Manali Riverside Lunch",
              description: "Try fresh Himachali trout or wood-fired plates along the Manalsu River.",
              activityType: "FOOD",
              locationName: "Old Manali Bridge Road",
              latitude: 32.2562,
              longitude: 77.1835,
              startTime: "12:30",
              endTime: "14:00",
              durationMinutes: 90,
              estimatedCost: 1200,
              currency: "INR",
              costBasis: "Estimated meal for 2",
              transportationMode: "WALKING",
              distanceFromPrevKm: 1.8,
              travelTimeFromPrevMin: 18,
              verificationStatus: "ESTIMATED",
              timeSlot: "AFTERNOON",
              sortOrder: 1,
            },
            {
              tripId: trip.id,
              title: "Vashisht Hot Springs & Village Viewpoint",
              description: "Relaxing late-afternoon stroll across the Beas to historic sandstone baths.",
              activityType: "RELAXATION",
              locationName: "Vashisht Village, Manali",
              latitude: 32.2654,
              longitude: 77.1886,
              startTime: "16:00",
              endTime: "18:00",
              durationMinutes: 120,
              estimatedCost: 400,
              currency: "INR",
              costBasis: "Estimated local cab & tea",
              transportationMode: "CAR",
              distanceFromPrevKm: 3.1,
              travelTimeFromPrevMin: 14,
              verificationStatus: "ESTIMATED",
              timeSlot: "EVENING",
              sortOrder: 2,
            },
          ],
        },
      },
    });

    await prisma.itineraryDay.create({
      data: {
        tripId: trip.id,
        dayNumber: 2,
        date: day2Date,
        title: "Solang Valley & Atal Tunnel High-Altitude Loop",
        description: "Alpine vistas, ropeway views, and crisp mountain air in Lahaul.",
        estimatedCost: 6800,
        estimatedTravelTimeMin: 95,
        routeDistanceKm: 44.2,
        routeDurationMin: 85,
        activities: {
          create: [
            {
              tripId: trip.id,
              title: "Solang Valley Ropeway & Meadow Walk",
              description: "Take the morning gondola up for panoramic views before afternoon crowds.",
              activityType: "ADVENTURE",
              locationName: "Solang Valley, Himachal Pradesh",
              latitude: 32.3168,
              longitude: 77.1575,
              startTime: "08:30",
              endTime: "11:30",
              durationMinutes: 180,
              estimatedCost: 2400,
              currency: "INR",
              costBasis: "Estimated ropeway tickets for 2",
              transportationMode: "CAR",
              distanceFromPrevKm: 13.5,
              travelTimeFromPrevMin: 35,
              verificationStatus: "ESTIMATED",
              timeSlot: "MORNING",
              sortOrder: 0,
            },
            {
              tripId: trip.id,
              title: "Sissu Waterfall & Lake Viewpoint",
              description: "Drive through Atal Tunnel into Lahaul Valley for dramatic snow-cliff backdrops.",
              activityType: "NATURE",
              locationName: "Sissu, Lahaul Valley",
              latitude: 32.4789,
              longitude: 77.1292,
              startTime: "13:00",
              endTime: "16:30",
              durationMinutes: 210,
              estimatedCost: 2200,
              currency: "INR",
              costBasis: "Estimated cab & lunch",
              transportationMode: "CAR",
              distanceFromPrevKm: 26.4,
              travelTimeFromPrevMin: 45,
              verificationStatus: "ESTIMATED",
              timeSlot: "AFTERNOON",
              sortOrder: 1,
            },
          ],
        },
      },
    });

    await prisma.notification.create({
      data: {
        userId: demoUser.id,
        tripId: trip.id,
        type: "SYSTEM",
        title: "Welcome to TripCraft AI",
        message: "Your sample Autumn Escape to Manali trip is ready to explore or customize.",
        actionUrl: `/trips/${trip.id}/itinerary`,
      },
    });
  }

  console.log(`Seeded ${seededDestinations.length} destinations, admin (${admin.email}), and demo user (${demoUser.email}).`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
