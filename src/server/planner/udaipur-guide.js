const TOURISM = "https://www.tourism.rajasthan.gov.in/udaipur.html";
const PALACE = "https://www.citypalacemuseum.org/";
const HAVELI = "https://wzccindia.com/wp-content/uploads/2019/06/RTI-Suo-Moto-Section.pdf#page=12";
const SHILPGRAM = "https://wzccindia.com/shilpgram-the-rural-arts-and-crafts-complex/";

// These are planning allowances in INR. Venue links are supplied for current rates and access.
const districts = [
  {
    title: "Old City palaces and Mewar heritage",
    description:
      "Explore the palace and Jagdish Chowk on foot, then follow the lanes down to the Lake Pichola waterfront. Return to Bagore Ki Haveli for the evening performance if tickets are available.",
    stops: [
      {
        id: "city-palace",
        name: "City Palace Museum",
        aliases: ["City Palace Udaipur"],
        area: "City Palace Complex, Old City",
        point: [24.576, 73.683],
        category: "CULTURE",
        minutes: 135,
        start: 570,
        price: 400,
        source: PALACE,
        detail:
          "Enter through Badi Pol and spend your museum time on the Mor Chowk mosaics, the Zenana Mahal galleries and the lake-facing balconies. Allow extra time for queues and narrow stairways.",
      },
      {
        id: "jagdish",
        name: "Jagdish Temple",
        area: "Jagdish Chowk, Old City",
        point: [24.57983, 73.68386],
        category: "CULTURE",
        minutes: 40,
        start: 540,
        price: 0,
        detail:
          "Look for the carved pillars and sculptures on the approach to the Vishnu temple. Dress modestly, leave shoes outside and check the worship schedule before climbing the entrance steps.",
      },
      {
        id: "gangaur",
        name: "Gangaur Ghat",
        area: "Lake Pichola, Old City waterfront",
        point: [24.57995, 73.68174],
        category: "SIGHTSEEING",
        minutes: 40,
        start: 960,
        price: 0,
        detail:
          "Rest by the waterfront and frame the lake and opposite shore from the ghat. Leave space for worshippers and take care on the steps at the waterline.",
      },
      {
        id: "dharohar",
        name: "Dharohar Folk Dance at Bagore Ki Haveli",
        area: "Bagore Ki Haveli, Gangaur Ghat",
        point: [24.58003, 73.68176],
        category: "CULTURE",
        minutes: 60,
        start: 1140,
        hours: "19:00-20:00",
        price: 200,
        source: HAVELI,
        detail:
          "Set aside the evening for Rajasthani dance and live folk music in the haveli courtyard. Check show dates and ticket release time, and reach the venue early for seating.",
      },
      {
        id: "haveli",
        name: "Bagore Ki Haveli Museum",
        area: "Gangaur Ghat Road, Old City",
        point: [24.58003, 73.68176],
        category: "CULTURE",
        minutes: 65,
        hours: "09:30-17:30",
        price: 100,
        source: HAVELI,
        detail:
          "Walk through the courtyards and period rooms to see costumes, household objects and the turban collection. The evening folk performance has separate admission.",
      },
    ],
  },
  {
    title: "Fateh Sagar and the northern gardens",
    description:
      "Combine fountains, folk art and the Maharana Pratap memorial with a late-afternoon lakefront walk. Use short auto rides between sites and walk along the water.",
    stops: [
      {
        id: "saheliyon",
        name: "Saheliyon Ki Bari",
        area: "Saheli Marg, northern Udaipur",
        point: [24.6025, 73.6853],
        category: "NATURE",
        minutes: 65,
        start: 570,
        price: 100,
        source: "https://www.incredibleindia.gov.in/en/rajasthan/udaipur/saheliyon-ki-bari",
        detail:
          "Follow the paths around the lotus pool, elephant fountains and marble pavilions. A morning visit gives you time to explore several courtyards before the afternoon lakefront walk.",
      },
      {
        id: "folk-museum",
        name: "Bharatiya Lok Kala Mandal",
        aliases: ["Bhartiya Lok Kala Mandal"],
        area: "Panchwati, near Chetak Circle",
        point: [24.5973, 73.691],
        category: "CULTURE",
        minutes: 70,
        start: 630,
        price: 150,
        source: "https://lokkalamandal.com/contact-us.html",
        detail:
          "See the puppets, masks and folk costumes. Ask at the entrance about the next puppet performance and whether admission covers it.",
      },
      {
        id: "moti",
        name: "Moti Magri and Maharana Pratap Memorial",
        area: "East of Fateh Sagar Lake",
        point: [24.59833, 73.68306],
        category: "CULTURE",
        minutes: 80,
        start: 810,
        price: 150,
        detail:
          "Visit the Maharana Pratap and Chetak memorial and look across Fateh Sagar from Pearl Hill. Check whether the hill road is open to vehicles if anyone wants to avoid the climb.",
      },
      {
        id: "fateh-sagar",
        name: "Fateh Sagar Lake Promenade",
        area: "Fateh Sagar Pal, eastern waterfront",
        point: [24.6011, 73.68],
        category: "RELAXATION",
        minutes: 70,
        start: 930,
        price: 0,
        detail:
          "Take a lakeside walk on the embankment and pause for views of the islands and Aravalli hills. The promenade is the planned activity. Snacks and boat rides are optional extras.",
      },
      {
        id: "sukhadia",
        name: "Sukhadia Circle",
        area: "Panchwati, northern Udaipur",
        point: [24.6018, 73.6907],
        category: "SIGHTSEEING",
        minutes: 40,
        start: 1050,
        price: 0,
        detail:
          "Loop around the fountain and look for seasonal street-food stalls nearby. Leave food purchases to the meal allowance.",
      },
    ],
  },
  {
    title: "Craft villages and the Aravalli hills",
    description:
      "Explore Shilpgram’s craft traditions and Badi’s quieter shore before a late-afternoon visit to Sajjangarh. Allow time for the hill road and confirm the last ascent at the gate.",
    stops: [
      {
        id: "shilpgram",
        name: "Shilpgram",
        area: "Hawala, west of Fateh Sagar",
        point: [24.61229, 73.66191],
        category: "CULTURE",
        minutes: 110,
        start: 660,
        hours: "11:00-19:00",
        price: 150,
        source: SHILPGRAM,
        detail:
          "Visit the regional huts to compare building styles, pottery, textiles and woodwork. Ask which artisans are demonstrating that day and allow extra time during the December festival.",
      },
      {
        id: "badi",
        name: "Badi Lake Shore",
        area: "Badi village, at the lake embankment",
        category: "NATURE",
        minutes: 55,
        start: 840,
        price: 0,
        detail:
          "Ask your driver for the accessible embankment near Badi village and arrange a pickup before leaving the car. Walk the public shore for hill views and skip the unmarked ridge paths if footing is poor.",
      },
      {
        id: "sajjangarh",
        name: "Sajjangarh Monsoon Palace",
        area: "Sajjangarh hilltop, western Udaipur",
        point: [24.594, 73.639],
        category: "SIGHTSEEING",
        minutes: 75,
        start: 945,
        price: 300,
        source: "https://www.incredibleindia.gov.in/en/rajasthan/udaipur/monsoon-palace",
        detail:
          "Take the hill road up to the palace and visit its terraces for the lake basin and Aravalli views in late-afternoon light. Confirm the last entry, vehicle or shuttle fee, and return ride before ascending.",
      },
      {
        id: "rajiv-gandhi-park",
        name: "Rajiv Gandhi Park",
        area: "Rani Road, western Fateh Sagar",
        point: [24.5999, 73.663],
        category: "RELAXATION",
        minutes: 45,
        start: 570,
        price: 100,
        detail:
          "Start with an easy garden walk on the western side of Fateh Sagar before heading to Shilpgram. Confirm the gate is open and save the longer walk for Badi Lake.",
      },
    ],
  },
  {
    title: "Ahar, gardens and Lake Pichola",
    description:
      "Start with Mewar’s archaeological collections at Ahar, then return to the city for gardens and a Lake Pichola outing. Keep time for luggage pickup and an onward transfer.",
    stops: [
      {
        id: "ahar",
        name: "Ahar Museum and Cenotaphs",
        area: "Ahar, eastern Udaipur",
        point: [24.58633, 73.7213],
        category: "CULTURE",
        minutes: 90,
        start: 630,
        hours: "09:45-17:15",
        price: 120,
        source:
          "https://www.culture.gov.in/files/inline-documents/Directory_of_Indian_Museums_080620231.pdf#page=475",
        detail:
          "Look for excavated pottery and sculpture at the small museum, then compare the domes of the marble memorials nearby if access is open. Check museum hours and confirm cenotaph access separately.",
      },
      {
        id: "gulab",
        name: "Gulab Bagh",
        area: "Surajpole, southern Udaipur",
        point: [24.5753, 73.693],
        category: "NATURE",
        minutes: 55,
        start: 690,
        price: 0,
        detail:
          "Take a shaded walk through the public garden paths around the library precinct. Treat any separately ticketed experiences inside the grounds as optional.",
      },
      {
        id: "doodh-talai",
        name: "Doodh Talai Lakefront",
        area: "Doodh Talai Road, southern Lake Pichola",
        point: [24.5684, 73.6861],
        category: "RELAXATION",
        minutes: 45,
        start: 840,
        price: 0,
        detail:
          "Walk the public lakefront for views toward the palace. Keep this stop short if the boat departure is fixed. The Karni Mata ropeway is an optional add-on with separate pricing.",
      },
      {
        id: "pichola",
        name: "Lake Pichola Boat Ride",
        aliases: ["Lake Pichola Sunset Boat"],
        area: "City Palace boat ticket counter, Lake Pichola",
        point: [24.576, 73.683],
        category: "SIGHTSEEING",
        minutes: 75,
        start: 930,
        price: 1000,
        source: "https://www.hrhhotels.com/boat-charters.php",
        detail:
          "Check the departure point, boat timetable, and last sailing at the ticket counter. Allow time for boarding and views of Jag Mandir and the Lake Palace from the water. Check whether your sailing includes an island stop.",
      },
      {
        id: "ambrai",
        name: "Ambrai Ghat",
        area: "Hanuman Ghat, across Lake Pichola from City Palace",
        point: [24.5776, 73.6799],
        category: "SIGHTSEEING",
        minutes: 40,
        start: 1020,
        price: 100,
        detail:
          "Walk through the Hanuman Ghat lanes for the view back across Pichola to the palace frontage. Check access at the ghat and leave time for your station or airport transfer.",
      },
    ],
  },
];

export function getUdaipurGuide(destination, convertPrice, daysCount = districts.length) {
  if (!/^udaipur(?:$|[,\s(-])/i.test(String(destination || "").trim())) return [];
  const routes = districts.map((district, index) => {
    if (daysCount >= districts.length || index !== 0) return district;
    const pichola = districts[3].stops.find((stop) => stop.id === "pichola");
    return {
      ...district,
      description:
        "Explore Jagdish Chowk and the City Palace on foot, then check boat departures for an afternoon outing on Lake Pichola.",
      stops: [...district.stops.slice(0, 2), pichola, ...district.stops.slice(2)],
    };
  });
  return routes.flatMap((district, districtIndex) =>
    district.stops
      .filter(
        (stop) => daysCount >= districts.length || districtIndex !== 3 || stop.id !== "pichola"
      )
      .map((stop) => ({
        candidateId: `udaipur:${stop.id}`,
        name: stop.name,
        aliases: stop.aliases || [],
        address: `${stop.area}, Udaipur`,
        latitude: stop.point?.[0] ?? null,
        longitude: stop.point?.[1] ?? null,
        category: stop.category,
        activityType: stop.category,
        description: stop.detail,
        estimatedDurationMin: stop.minutes,
        visitWindowStart: stop.start,
        openingHoursText: stop.hours || null,
        estimatedCost: convertPrice(stop.price),
        costBasis: stop.price
          ? "Admission or activity allowance for the whole group. Check current rates, concessions and extras."
          : "Public visit allowance. Optional purchases and separate attractions cost extra.",
        sourceUrl: stop.source || TOURISM,
        sourceProvider: "Udaipur destination guide",
        verificationStatus: "ESTIMATED",
        district: districtIndex + 1,
        dayTitle: district.title,
        dayDescription: district.description,
      }))
  );
}
