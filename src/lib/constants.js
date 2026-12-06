export const APP_NAME = "TripCraft AI";
export const APP_TAGLINE = "Dream. Plan. Explore.";
export const MAX_ITINERARY_DAYS = 60;

export const CURRENCIES = [
  { code: "INR", symbol: "₹", name: "Indian Rupee" },
  { code: "USD", symbol: "$", name: "US Dollar" },
  { code: "EUR", symbol: "€", name: "Euro" },
  { code: "GBP", symbol: "£", name: "British Pound" },
  { code: "JPY", symbol: "¥", name: "Japanese Yen" },
  { code: "AED", symbol: "د.إ", name: "UAE Dirham" },
  { code: "AUD", symbol: "A$", name: "Australian Dollar" },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar" },
  { code: "THB", symbol: "฿", name: "Thai Baht" },
];

export const TRAVEL_INTERESTS = [
  "Adventure",
  "Nature",
  "Beaches",
  "Mountains",
  "Wildlife",
  "History",
  "Culture",
  "Religious places",
  "Local food",
  "Photography",
  "Shopping",
  "Nightlife",
  "Relaxation",
  "Road trips",
  "Hidden gems",
  "Family-friendly activities",
];

export const TRANSPORT_MODES = [
  { value: "FLIGHT", label: "Flight" },
  { value: "TRAIN", label: "Train" },
  { value: "BUS", label: "Bus" },
  { value: "CAR", label: "Car" },
  { value: "MOTORCYCLE", label: "Motorcycle" },
  { value: "RENTAL_SCOOTER", label: "Rental scooter" },
  { value: "METRO", label: "Metro / Urban Rail" },
  { value: "AUTO", label: "Auto-rickshaw" },
  { value: "TAXI", label: "Cab / Taxi" },
  { value: "FERRY", label: "Ferry / Boat" },
  { value: "SHARED_TRANSPORT", label: "Shared Shuttle / Carpool" },
  { value: "PUBLIC_TRANSPORT", label: "Public transportation" },
  { value: "WALKING", label: "Walking" },
  { value: "MIXED", label: "Mixed transportation" },
];

export const ORIGIN_LOCATION_TYPES = [
  { value: "HOME", label: "Home" },
  { value: "COLLEGE", label: "College / Campus" },
  { value: "OFFICE", label: "Office / Workplace" },
  { value: "STATION", label: "Railway / Bus Station" },
  { value: "AIRPORT", label: "Airport" },
  { value: "CUSTOM", label: "Custom location" },
];

export const ACCOMMODATION_OPTIONS = [
  { value: "HOSTEL", label: "Hostel" },
  { value: "BUDGET_HOTEL", label: "Budget hotel" },
  { value: "STANDARD_HOTEL", label: "Standard hotel" },
  { value: "LUXURY_HOTEL", label: "Luxury hotel" },
  { value: "RESORT", label: "Resort" },
  { value: "HOMESTAY", label: "Homestay" },
  { value: "CAMPING", label: "Camping" },
  { value: "ALREADY_BOOKED", label: "Already booked" },
];

export const BUDGET_CATEGORIES = [
  { value: "TRANSPORTATION", label: "Transportation", color: "#293B59" },
  { value: "ACCOMMODATION", label: "Accommodation", color: "#344C3D" },
  { value: "FOOD", label: "Food & Dining", color: "#C69B50" },
  { value: "LOCAL_TRAVEL", label: "Local Travel", color: "#4D6D62" },
  { value: "ACTIVITIES", label: "Activities", color: "#B65335" },
  { value: "ENTRY_TICKETS", label: "Entry Tickets", color: "#8C5132" },
  { value: "SHOPPING", label: "Shopping", color: "#A66A46" },
  { value: "EMERGENCY_FUND", label: "Emergency Fund", color: "#B9382C" },
  { value: "MISCELLANEOUS", label: "Miscellaneous", color: "#746658" },
];

export const DIETARY_PREFERENCES = [
  "Vegetarian",
  "Vegan",
  "Halal",
  "Gluten-Free",
  "Jain",
  "Kosher",
  "No Restrictions",
];

export const TRIP_STATUS_LABELS = {
  DRAFT: { label: "Draft", tone: "neutral" },
  PLANNING: { label: "Planning", tone: "info" },
  UPCOMING: { label: "Upcoming", tone: "primary" },
  ACTIVE: { label: "Active", tone: "accent" },
  COMPLETED: { label: "Completed", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "danger" },
  ARCHIVED: { label: "Archived", tone: "neutral" },
};

export const DAY_ROUTE_COLORS = [
  "#B65335",
  "#344C3D",
  "#293B59",
  "#C69B50",
  "#8C4A32",
  "#2B6662",
  "#6B4E3D",
  "#9E6B3B",
];
