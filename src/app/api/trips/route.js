import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { tripCreateSchema, tripStatusSchema } from "@/lib/validations/trip";
import { calculateDurationDays } from "@/lib/utils";
import { geocodeLocation } from "@/lib/geoapify";
import { mulMoney, roundMoney } from "@/lib/money";
import { recordAuditLog } from "@/lib/audit";

const DEFAULT_COVER_IMAGES = [
  "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
];

function serializeTrip(trip) {
  return {
    ...trip,
    totalBudget: Number(trip.totalBudget),
    estimatedTotalCost: Number(trip.estimatedTotalCost),
    actualSpent: (trip.expenses || []).reduce((acc, e) => acc + Number(e.convertedAmount), 0),
  };
}

export async function GET(request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    const status = (searchParams.get("status") || "").trim();
    const sort = searchParams.get("sort") || "startDate";
    const statusFilter = status && status !== "ALL" ? tripStatusSchema.parse(status) : undefined;

    const where = {
      OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }],
      status: statusFilter,
      ...(q
        ? {
            AND: [
              {
                OR: [
                  { title: { contains: q, mode: "insensitive" } },
                  { destinationName: { contains: q, mode: "insensitive" } },
                  { originName: { contains: q, mode: "insensitive" } },
                ],
              },
            ],
          }
        : {}),
    };

    const orderBy =
      sort === "budget"
        ? { totalBudget: "desc" }
        : sort === "updated"
          ? { updatedAt: "desc" }
          : { startDate: "asc" };

    const trips = await prisma.trip.findMany({
      where,
      orderBy,
      include: {
        members: {
          include: {
            user: {
              select: { id: true, name: true, image: true, email: true },
            },
          },
        },
        expenses: {
          select: { convertedAmount: true },
        },
        _count: {
          select: { days: true, activities: true },
        },
      },
    });

    return apiSuccess({
      trips: trips.map(serializeTrip),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const user = await requireAuth();
    const body = await readJson(request);
    const data = tripCreateSchema.parse(body);

    const startDate = new Date(data.startDate);
    const endDate = new Date(data.endDate);
    const durationDays = calculateDurationDays(startDate, endDate);

    // Geocode destination & origin if coordinates were not chosen from dropdown
    let destLat = data.destinationLat ?? null;
    let destLng = data.destinationLng ?? null;
    let destCountry = data.destinationCountry ?? null;
    let destCity = data.destinationCity ?? null;

    if (destLat === null || destLng === null) {
      const geo = await geocodeLocation(data.destinationName);
      if (geo) {
        destLat = geo.latitude;
        destLng = geo.longitude;
        destCountry = destCountry || geo.country;
        destCity = destCity || geo.city;
      }
    }

    let originLat = data.originLat ?? null;
    let originLng = data.originLng ?? null;
    if (originLat === null || originLng === null) {
      const geoOrigin = await geocodeLocation(data.originName);
      if (geoOrigin) {
        originLat = geoOrigin.latitude;
        originLng = geoOrigin.longitude;
      }
    }

    const totalTravellers = data.adultsCount + data.childrenCount;
    const groupBudget = data.isPerPersonBudget
      ? roundMoney(mulMoney(data.totalBudget, totalTravellers))
      : roundMoney(data.totalBudget);

    // Match curated destination if available for cover image
    const matchedDest = await prisma.destination.findFirst({
      where: {
        OR: [
          { name: { contains: data.destinationCity || data.destinationName.split(",")[0], mode: "insensitive" } },
          { city: { contains: data.destinationCity || data.destinationName.split(",")[0], mode: "insensitive" } },
        ],
      },
      select: { id: true, coverImage: true },
    });

    const title =
      data.title ||
      `${durationDays}-Day ${data.destinationCity || data.destinationName.split(",")[0]} Trip`;

    const coverImage =
      matchedDest?.coverImage ||
      DEFAULT_COVER_IMAGES[Math.floor(Math.random() * DEFAULT_COVER_IMAGES.length)];

    // Default budget split across categories
    const defaultSplits = [
      { category: "ACCOMMODATION", ratio: 0.32 },
      { category: "TRANSPORTATION", ratio: 0.22 },
      { category: "FOOD", ratio: 0.2 },
      { category: "ACTIVITIES", ratio: 0.14 },
      { category: "LOCAL_TRAVEL", ratio: 0.06 },
      { category: "MISCELLANEOUS", ratio: 0.06 },
    ];

    const trip = await prisma.trip.create({
      data: {
        title,
        coverImage,
        originName: data.originName,
        originLat,
        originLng,
        destinationName: data.destinationName,
        destinationCountry: destCountry,
        destinationCity: destCity,
        destinationLat: destLat,
        destinationLng: destLng,
        additionalDestinations: data.additionalDestinations,
        isRoundTrip: data.isRoundTrip,
        startDate,
        endDate,
        flexibleDates: data.flexibleDates,
        durationDays,
        arrivalTime: data.arrivalTime || null,
        departureTime: data.departureTime || null,
        travellerType: data.travellerType,
        adultsCount: data.adultsCount,
        childrenCount: data.childrenCount,
        totalBudget: groupBudget,
        currency: data.currency,
        isPerPersonBudget: data.isPerPersonBudget,
        travelStyle: data.travelStyle,
        includesTransport: data.includesTransport,
        includesAccommodation: data.includesAccommodation,
        interests: data.interests,
        transportModes: data.transportModes,
        accommodationPrefs: data.accommodationPrefs,
        pace: data.pace,
        accessibilityNeeds: data.accessibilityNeeds || null,
        dietaryPrefs: data.dietaryPrefs,
        mustVisit: data.mustVisit,
        placesToAvoid: data.placesToAvoid,
        maxDailyTravelMinutes: data.maxDailyTravelMinutes ?? null,
        preferredWakeTime: data.preferredWakeTime || null,
        additionalInstructions: data.additionalInstructions || null,
        status: data.status,
        ownerId: user.id,
        destinationId: matchedDest?.id || null,
        members: {
          create: {
            userId: user.id,
            role: "OWNER",
          },
        },
        budgetCategories: {
          create: defaultSplits.map((s) => ({
            category: s.category,
            allocatedAmount: roundMoney(groupBudget * s.ratio),
          })),
        },
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, name: true, image: true, email: true } },
          },
        },
      },
    });

    await recordAuditLog({
      tripId: trip.id,
      userId: user.id,
      action: "TRIP_CREATED",
      entityType: "Trip",
      entityId: trip.id,
      details: { title: trip.title, destination: trip.destinationName },
    });

    return apiSuccess({ trip: serializeTrip(trip) }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
