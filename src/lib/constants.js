export const APP_NAME = "TripCraft AI";
export const APP_TAGLINE = "Dream. Plan. Explore.";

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
  { value: "PUBLIC_TRANSPORT", label: "Public transportation" },
  { value: "WALKING", label: "Walking" },
  { value: "MIXED", label: "Mixed transportation" },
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
  { value: "TRANSPORTATION", label: "Transportation", color: "#047857" },
  { value: "ACCOMMODATION", label: "Accommodation", color: "#0F766E" },
  { value: "FOOD", label: "Food & Dining", color: "#F59E0B" },
  { value: "LOCAL_TRAVEL", label: "Local Travel", color: "#0284C7" },
  { value: "ACTIVITIES", label: "Activities", color: "#16A34A" },
  { value: "ENTRY_TICKETS", label: "Entry Tickets", color: "#8B5CF6" },
  { value: "SHOPPING", label: "Shopping", color: "#EC4899" },
  { value: "EMERGENCY_FUND", label: "Emergency Fund", color: "#DC2626" },
  { value: "MISCELLANEOUS", label: "Miscellaneous", color: "#64748B" },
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
};

export const DAY_ROUTE_COLORS = [
  "#047857",
  "#0F766E",
  "#F59E0B",
  "#2563EB",
  "#9333EA",
  "#E11D48",
  "#0D9488",
  "#D97706",
];
