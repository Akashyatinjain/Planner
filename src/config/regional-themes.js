export const REGIONAL_THEMES = {
  default: {
    key: "default",
    label: "Incredible India",
    tagline: "Somewhere between fortresses, rivers, and mountain passes",
    accentHex: "#B65335",
    secondaryHex: "#344C3D",
    goldHex: "#C69B50",
    surfaceWash: "from-[#F5EBDD] via-[#FFF9EF] to-[#EEDCC4]",
    illustration: "/illustrations/hero/india-heritage-hero.webp",
    motif: "arch",
  },
  rajasthan: {
    key: "rajasthan",
    label: "Rajasthan — Land of Kings",
    tagline: "Sandstone ramparts, sculpted jharokhas, and golden dunes",
    accentHex: "#B65335",
    secondaryHex: "#8F4F2E",
    goldHex: "#C69B50",
    surfaceWash: "from-[#F6E6CF] via-[#FFF8EC] to-[#E8C9A1]",
    illustration: "/illustrations/regions/rajasthan.webp",
    motif: "jharokha",
  },
  himachal: {
    key: "himachal",
    label: "Himalayas & Uttarakhand",
    tagline: "Deodar cedar valleys, winding alpine passes, and misted ridges",
    accentHex: "#2F4D3F",
    secondaryHex: "#3B5266",
    goldHex: "#C69B50",
    surfaceWash: "from-[#E8ECE8] via-[#FAF7F0] to-[#D6E0DC]",
    illustration: "/illustrations/regions/himachal.webp",
    motif: "mountain",
  },
  kerala: {
    key: "kerala",
    label: "Kerala — God's Own Country",
    tagline: "Calm palm-fringed backwaters and slow timber kettuvallams",
    accentHex: "#2D5441",
    secondaryHex: "#2B6662",
    goldHex: "#C69B50",
    surfaceWash: "from-[#EAEFE7] via-[#FBF7ED] to-[#D4E2DA]",
    illustration: "/illustrations/regions/kerala.webp",
    motif: "backwaters",
  },
  goa: {
    key: "goa",
    label: "Goa — Where the Sea Meets the Soul",
    tagline: "Ochre courtyards, palm avenues, and golden Arabian Sea sunsets",
    accentHex: "#1F6869",
    secondaryHex: "#C86239",
    goldHex: "#C69B50",
    surfaceWash: "from-[#F4ECE0] via-[#FFF9F0] to-[#D7E6E4]",
    illustration: "/illustrations/regions/goa.webp",
    motif: "coastal",
  },
  maharashtra: {
    key: "maharashtra",
    label: "Maharashtra — Forts & Sahyadris",
    tagline: "Basalt ridges, Konkan sea winds, and misty Maratha citadels",
    accentHex: "#B85527",
    secondaryHex: "#344C3D",
    goldHex: "#C69B50",
    surfaceWash: "from-[#F2E9DF] via-[#FCF8F0] to-[#DFD7CA]",
    illustration: "/illustrations/regions/maharashtra.webp",
    motif: "sahyadri",
  },
  northeast: {
    key: "northeast",
    label: "North-East — Above the Clouds",
    tagline: "Living root bridges, misty terraced slopes, and plunging cascades",
    accentHex: "#285443",
    secondaryHex: "#46647B",
    goldHex: "#C69B50",
    surfaceWash: "from-[#E7EFEA] via-[#FAF7F0] to-[#D2E0DF]",
    illustration: "/illustrations/regions/northeast.webp",
    motif: "clouds",
  },
  varanasi: {
    key: "varanasi",
    label: "Varanasi — Timeless Ghats",
    tagline: "Morning bells, glowing sandstone steps, and serene river drifts",
    accentHex: "#A8562F",
    secondaryHex: "#293B59",
    goldHex: "#C69B50",
    surfaceWash: "from-[#F5E8D6] via-[#FFF8EC] to-[#E6D1B6]",
    illustration: "/illustrations/regions/varanasi.webp",
    motif: "ghats",
  },
  gujarat: {
    key: "gujarat",
    label: "Gujarat — Stepwells & Crafts",
    tagline: "Ajrakh indigo textiles, white salt horizons, and carved vavs",
    accentHex: "#293B59",
    secondaryHex: "#A64434",
    goldHex: "#C69B50",
    surfaceWash: "from-[#EFE7DB] via-[#FFF9F0] to-[#D8DDD9]",
    illustration: "/illustrations/regions/rajasthan.webp",
    motif: "stepwell",
  },
};

export function resolveRegionKey(text = "") {
  const clean = String(text || "").toLowerCase();
  if (/(jaipur|udaipur|jodhpur|jaisalmer|pushkar|rajasthan|bikaner|mount abu)/.test(clean)) {
    return "rajasthan";
  }
  if (/(manali|shimla|dharamshala|kasol|spiti|leh|ladakh|rishikesh|mussoorie|nainital|himachal|uttarakhand|kashmir|srinagar|gulmarg)/.test(clean)) {
    return "himachal";
  }
  if (/(munnar|alleppey|alappuzha|kochi|wayanad|kovalam|kerala|backwater)/.test(clean)) {
    return "kerala";
  }
  if (/(goa|panaji|palolem|agonda|anjuna)/.test(clean)) {
    return "goa";
  }
  if (/(mumbai|pune|lonavala|mahabaleshwar|aurangabad|ajanta|maharashtra|konkan)/.test(clean)) {
    return "maharashtra";
  }
  if (/(meghalaya|shillong|cherrapunji|sikkim|gangtok|assam|kaziranga|arunachal|tawang|darjeeling|north-?east)/.test(clean)) {
    return "northeast";
  }
  if (/(varanasi|banaras|kashi|prayagraj)/.test(clean)) {
    return "varanasi";
  }
  if (/(gujarat|kutch|ahmedabad|dwarka|gir)/.test(clean)) {
    return "gujarat";
  }
  return "default";
}

export function getRegionalTheme(textOrKey = "") {
  if (REGIONAL_THEMES[textOrKey]) return REGIONAL_THEMES[textOrKey];
  return REGIONAL_THEMES[resolveRegionKey(textOrKey)] || REGIONAL_THEMES.default;
}
