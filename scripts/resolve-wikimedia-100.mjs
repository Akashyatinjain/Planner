import fs from "fs";
import path from "path";

const TARGETS = [
  // Part 1: Maharashtra, Goa, Gujarat, Rajasthan, Delhi, UP (24)
  { slug: "mumbai-maharashtra", wiki: ["Gateway_of_India", "Marine_Drive,_Mumbai", "Mumbai"] },
  { slug: "lonavala-maharashtra", wiki: ["Lonavala", "Karla_Caves", "Rajmachi"] },
  { slug: "mahabaleshwar-maharashtra", wiki: ["Mahabaleshwar", "Venna_Lake", "Pratapgad"] },
  { slug: "ajanta-and-ellora-maharashtra", wiki: ["Ellora_Caves", "Ajanta_Caves", "Kailasa_temple,_Ellora"] },
  { slug: "north-goa", wiki: ["Fort_Aguada", "Chapora_Fort", "Calangute"] },
  { slug: "south-goa", wiki: ["Palolem_Beach", "Colva", "Cabo_de_Rama"] },
  { slug: "old-goa", wiki: ["Basilica_of_Bom_Jesus", "Se_Cathedral,_Goa", "Old_Goa"] },
  { slug: "rann-of-kutch-gujarat", wiki: ["Rann_of_Kutch", "Great_Rann_of_Kutch", "Kalo_Dungar"] },
  { slug: "dwarka-gujarat", wiki: ["Dwarkadhish_Temple", "Dwarka", "Bet_Dwarka"] },
  { slug: "somnath-gujarat", wiki: ["Somnath_temple", "Prabhas_Patan"] },
  { slug: "gir-national-park-gujarat", wiki: ["Gir_Forest_National_Park", "Asiatic_lion"] },
  { slug: "statue-of-unity-gujarat", wiki: ["Statue_of_Unity", "Sardar_Sarovar_Dam"] },
  { slug: "jaipur-rajasthan", wiki: ["Hawa_Mahal", "Amber_Fort", "Jal_Mahal"] },
  { slug: "udaipur-rajasthan", wiki: ["City_Palace,_Udaipur", "Lake_Pichola", "Jag_Mandir"] },
  { slug: "jaisalmer-rajasthan", wiki: ["Jaisalmer_Fort", "Jaisalmer", "Patwon_Ki_Haveli"] },
  { slug: "jodhpur-rajasthan", wiki: ["Mehrangarh", "Jodhpur", "Umaid_Bhawan_Palace"] },
  { slug: "pushkar-rajasthan", wiki: ["Pushkar", "Pushkar_Lake", "Brahma_Temple,_Pushkar"] },
  { slug: "mount-abu-rajasthan", wiki: ["Dilwara_Temples", "Nakki_Lake", "Mount_Abu"] },
  { slug: "new-delhi", wiki: ["India_Gate", "Humayun%27s_Tomb", "Qutb_Minar"] },
  { slug: "agra-uttar-pradesh", wiki: ["Taj_Mahal", "Agra_Fort", "Fatehpur_Sikri"] },
  { slug: "varanasi-uttar-pradesh", wiki: ["Dashashwamedh_Ghat", "Varanasi", "Sarnath"] },
  { slug: "ayodhya-uttar-pradesh", wiki: ["Ram_Mandir", "Ayodhya", "Sarayu"] },
  { slug: "mathura-uttar-pradesh", wiki: ["Krishna_Janmasthan_Temple_Complex", "Mathura", "Vishram_Ghat"] },
  { slug: "vrindavan-uttar-pradesh", wiki: ["Prem_Mandir,_Vrindavan", "Banke_Bihari_Temple", "Vrindavan"] },

  // Part 2: Uttarakhand, Himachal, J&K, Ladakh, Punjab, Haryana, Chandigarh (22)
  { slug: "rishikesh-uttarakhand", wiki: ["Lakshman_Jhula", "Rishikesh", "Triveni_Ghat"] },
  { slug: "haridwar-uttarakhand", wiki: ["Har_Ki_Pauri", "Haridwar"] },
  { slug: "mussoorie-uttarakhand", wiki: ["Mussoorie", "Kempty_Falls"] },
  { slug: "nainital-uttarakhand", wiki: ["Naini_Lake", "Nainital", "Naina_Devi_Temple"] },
  { slug: "kedarnath-uttarakhand", wiki: ["Kedarnath_Temple", "Kedarnath"] },
  { slug: "manali-himachal-pradesh", wiki: ["Hidimba_Devi_Temple", "Solang_Valley", "Manali,_Himachal_Pradesh"] },
  { slug: "shimla-himachal-pradesh", wiki: ["The_Ridge,_Shimla", "Christ_Church,_Shimla", "Shimla"] },
  { slug: "kasol-himachal-pradesh", wiki: ["Parvati_Valley", "Kasol", "Manikaran"] },
  { slug: "spiti-valley-himachal-pradesh", wiki: ["Key_Monastery", "Spiti_Valley", "Kaza,_Himachal_Pradesh"] },
  { slug: "dharamshala-himachal-pradesh", wiki: ["McLeod_Ganj", "Dharamshala", "Himachal_Pradesh_Cricket_Association_Stadium"] },
  { slug: "dalhousie-himachal-pradesh", wiki: ["Khajjiar", "Dalhousie,_India"] },
  { slug: "srinagar-jammu-kashmir", wiki: ["Dal_Lake", "Shalimar_Bagh,_Srinagar", "Srinagar"] },
  { slug: "gulmarg-jammu-kashmir", wiki: ["Gulmarg", "Gulmarg_Gondola"] },
  { slug: "pahalgam-jammu-kashmir", wiki: ["Pahalgam", "Betaab_Valley"] },
  { slug: "sonamarg-jammu-kashmir", wiki: ["Sonamarg", "Thajiwas_Glacier"] },
  { slug: "leh-ladakh", wiki: ["Leh_Palace", "Shanti_Stupa,_Ladakh", "Leh"] },
  { slug: "nubra-valley-ladakh", wiki: ["Diskit_Monastery", "Nubra_Valley"] },
  { slug: "pangong-tso-ladakh", wiki: ["Pangong_Tso"] },
  { slug: "amritsar-punjab", wiki: ["Golden_Temple", "Jallianwala_Bagh", "Wagah"] },
  { slug: "anandpur-sahib-punjab", wiki: ["Virasat-e-Khalsa", "Takht_Sri_Kesgarh_Sahib", "Anandpur_Sahib"] },
  { slug: "kurukshetra-haryana", wiki: ["Brahma_Sarovar", "Kurukshetra"] },
  { slug: "chandigarh", wiki: ["Rock_Garden_of_Chandigarh", "Sukhna_Lake", "Capitol_Complex,_Chandigarh"] },

  // Part 3: MP, Bihar, Odisha, WB, Sikkim, Assam, Meghalaya, Arunachal, Nagaland, Manipur, Mizoram, Tripura, Jharkhand, Chhattisgarh (28)
  { slug: "ujjain-madhya-pradesh", wiki: ["Mahakaleshwar_Jyotirlinga", "Ujjain", "Ram_Ghat,_Ujjain"] },
  { slug: "khajuraho-madhya-pradesh", wiki: ["Khajuraho_Group_of_Monuments", "Kandariya_Mahadeva_Temple"] },
  { slug: "sanchi-madhya-pradesh", wiki: ["Sanchi", "Stupa_1,_Sanchi"] },
  { slug: "pachmarhi-madhya-pradesh", wiki: ["Pachmarhi", "Dhoopgarh"] },
  { slug: "bodh-gaya-bihar", wiki: ["Mahabodhi_Temple", "Bodh_Gaya"] },
  { slug: "nalanda-bihar", wiki: ["Nalanda_mahavihara", "Nalanda"] },
  { slug: "puri-odisha", wiki: ["Jagannath_Temple,_Puri", "Puri_Beach"] },
  { slug: "konark-odisha", wiki: ["Konark_Sun_Temple", "Konark"] },
  { slug: "bhubaneswar-odisha", wiki: ["Lingaraj_Temple", "Udayagiri_and_Khandagiri_Caves", "Bhubaneswar"] },
  { slug: "chilika-lake-odisha", wiki: ["Chilika_Lake", "Kalijai_Temple"] },
  { slug: "kolkata-west-bengal", wiki: ["Victoria_Memorial,_Kolkata", "Howrah_Bridge", "Dakshineswar_Kali_Temple"] },
  { slug: "darjeeling-west-bengal", wiki: ["Darjeeling_Himalayan_Railway", "Darjeeling", "Tiger_Hill,_Darjeeling"] },
  { slug: "sundarbans-west-bengal", wiki: ["Sundarbans_National_Park", "Sundarbans", "Royal_Bengal_Tiger"] },
  { slug: "kalimpong-west-bengal", wiki: ["Kalimpong", "Zang_Dhok_Palri_Phodang"] },
  { slug: "gangtok-sikkim", wiki: ["Rumtek_Monastery", "Gangtok", "Tsomgo_Lake"] },
  { slug: "pelling-sikkim", wiki: ["Pemayangtse_Monastery", "Pelling"] },
  { slug: "lachung-sikkim", wiki: ["Yumthang_Valley", "Lachung"] },
  { slug: "guwahati-assam", wiki: ["Kamakhya_Temple", "Brahmaputra_River", "Umananda_Temple"] },
  { slug: "kaziranga-national-park-assam", wiki: ["Kaziranga_National_Park", "Indian_rhinoceros"] },
  { slug: "majuli-assam", wiki: ["Majuli", "Satra"] },
  { slug: "shillong-meghalaya", wiki: ["Umiam_Lake", "Shillong", "Elephant_Falls"] },
  { slug: "cherrapunji-meghalaya", wiki: ["Nohkalikai_Falls", "Sohra,_Meghalaya"] },
  { slug: "dawki-meghalaya", wiki: ["Umngot_River", "Dawki"] },
  { slug: "tawang-arunachal-pradesh", wiki: ["Tawang_Monastery", "Sela_Pass", "Tawang"] },
  { slug: "ziro-valley-arunachal-pradesh", wiki: ["Ziro", "Lower_Subansiri_district", "Apatani_people"] },
  { slug: "kohima-nagaland", wiki: ["Kohima", "Dzükou_Valley", "Kisama_Heritage_Village"] },
  { slug: "loktak-lake-manipur", wiki: ["Loktak_Lake", "Keibul_Lamjao_National_Park"] },
  { slug: "aizawl-mizoram", wiki: ["Aizawl", "Reiek"] },

  // Part 4: Tripura, Jharkhand, Chhattisgarh, Karnataka, Kerala, TN, AP, Telangana, Puducherry, Andaman, Lakshadweep, Diu (26)
  { slug: "udaipur-tripura", wiki: ["Neermahal", "Tripura_Sundari_temple", "Udaipur,_Tripura"] },
  { slug: "deoghar-jharkhand", wiki: ["Deoghar", "Baidyanath_Temple", "Deoghar_district"] },
  { slug: "chitrakote-falls-chhattisgarh", wiki: ["Chitrakote_Falls"] },
  { slug: "bengaluru-karnataka", wiki: ["Vidhana_Soudha", "Lalbagh_Botanical_Garden", "Bangalore_Palace"] },
  { slug: "mysuru-karnataka", wiki: ["Mysore_Palace", "Chamundi_Hills", "Brindavan_Gardens"] },
  { slug: "coorg-karnataka", wiki: ["Abbey_Falls", "Kodagu_district", "Talakaveri"] },
  { slug: "hampi-karnataka", wiki: ["Hampi", "Virupaksha_Temple,_Hampi", "Vittala_Temple"] },
  { slug: "gokarna-karnataka", wiki: ["Om_Beach", "Gokarna,_Karnataka"] },
  { slug: "munnar-kerala", wiki: ["Munnar", "Eravikulam_National_Park", "Mattupetty_Dam"] },
  { slug: "alleppey-kerala", wiki: ["Kerala_backwaters", "Alappuzha"] },
  { slug: "wayanad-kerala", wiki: ["Edakkal_Caves", "Banasura_Sagar_Dam", "Wayanad_district"] },
  { slug: "varkala-kerala", wiki: ["Varkala_Beach", "Janardanaswamy_Temple"] },
  { slug: "ooty-tamil-nadu", wiki: ["Nilgiri_Mountain_Railway", "Ooty", "Ooty_Lake"] },
  { slug: "kodaikanal-tamil-nadu", wiki: ["Kodaikanal_Lake", "Kodaikanal", "Pillar_Rocks"] },
  { slug: "rameswaram-tamil-nadu", wiki: ["Ramanathaswamy_Temple", "Pamban_Bridge", "Dhanushkodi"] },
  { slug: "madurai-tamil-nadu", wiki: ["Meenakshi_Temple,_Madurai", "Thirumalai_Nayakkar_Mahal"] },
  { slug: "tirupati-andhra-pradesh", wiki: ["Venkateswara_Temple,_Tirumala", "Tirupati"] },
  { slug: "araku-valley-andhra-pradesh", wiki: ["Araku_Valley", "Borra_Caves"] },
  { slug: "visakhapatnam-andhra-pradesh", wiki: ["Ramakrishna_Mission_Beach", "Kailasagiri", "Visakhapatnam"] },
  { slug: "hyderabad-telangana", wiki: ["Charminar", "Golconda_Fort", "Hussain_Sagar"] },
  { slug: "warangal-telangana", wiki: ["Ramappa_Temple", "Thousand_Pillar_Temple", "Warangal_Fort"] },
  { slug: "puducherry", wiki: ["Promenade_Beach", "Auroville", "Pondicherry"] },
  { slug: "swaraj-dweep-andaman", wiki: ["Havelock_Island", "Radhanagar_Beach"] },
  { slug: "port-blair-andaman", wiki: ["Cellular_Jail", "Ross_Island_(Andaman)", "Port_Blair"] },
  { slug: "agatti-island-lakshadweep", wiki: ["Agatti_Island", "Bangaram_Atoll", "Lakshadweep"] },
  { slug: "diu-daman-and-diu", wiki: ["Diu_Fort", "Diu,_India", "Naida_Caves"] },
];

function isUsablePhotoUrl(url) {
  if (!url || typeof url !== "string") return false;
  if (!url.startsWith("https://")) return false;
  if (/\.(svg|gif|pdf|ogv|ogg)$/i.test(url)) return false;
  if (/(flag|emblem|coat_of_arms|locator|map|seal|logo|blank)/i.test(url)) return false;
  return true;
}

async function fetchSummaryPhoto(title) {
  const endpoint = `https://en.wikipedia.org/api/rest_v1/page/summary/${title}`;
  try {
    const res = await fetch(endpoint, {
      headers: { "User-Agent": "TripCraftAI/1.0 (contact@tripcraft.ai)" },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const url = json?.thumbnail?.source || json?.originalimage?.source || null;
    if (!isUsablePhotoUrl(url)) return null;
    // Request crisp >= 960px thumbnail variant cleanly
    return url.replace(/\/\d+px-/, "/960px-");
  } catch {
    return null;
  }
}

async function main() {
  const out = {};
  const usedUrls = new Set();

  for (const item of TARGETS) {
    const gallery = [];
    for (const title of item.wiki) {
      const url = await fetchSummaryPhoto(title);
      if (url && !gallery.includes(url)) {
        gallery.push(url);
      }
    }

    let primary = gallery.find((u) => !usedUrls.has(u)) || gallery[0] || null;
    if (primary) usedUrls.add(primary);

    out[item.slug] = {
      coverImage: primary,
      galleryImages: gallery.slice(0, 3),
    };
    console.log(`${item.slug.padEnd(32)} -> ${primary ? "OK" : "MISSING"} (gallery=${gallery.length})`);
  }

  const outPath = path.resolve(import.meta.dirname, "../prisma/data/verified-media.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));

  const missing = Object.entries(out).filter(([, v]) => !v.coverImage);
  console.log(`\nTotal resolved: ${Object.keys(out).length}, Missing: ${missing.length}, Unique URLs: ${usedUrls.size}`);
  if (missing.length > 0) {
    console.log("Missing slugs:", missing.map(([s]) => s));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
