import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { BadRequestError } from "@/lib/errors";
import { calculateDurationDays } from "@/lib/utils";
import { geocodeLocation } from "@/lib/geoapify";
import { allocateWeightedMinor, mulMoney, roundMoney } from "@/lib/money";
import { recordAuditLog } from "@/lib/audit";
import { hashToken } from "@/server/security/tokens";
import { mapTripSummaryDto, tripRepository } from "@/server/repositories/trip.repository";
import { majorToMinor, normalizeBigInt, normalizeDecimal } from "@/server/repositories/base";
import {
  MAX_BUDGET_MAJOR,
  tripCreateSchema,
  tripListQuerySchema,
  tripStatusSchema,
  tripUpdateSchema,
} from "@/schemas/trip.schema";

const DEFAULT_COVER_IMAGES = [
  "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
];

function inferTimezone(country) {
  const normalized = (country || "").toLowerCase();
  if (normalized.includes("india")) return "Asia/Kolkata";
  if (normalized.includes("japan")) return "Asia/Tokyo";
  if (normalized.includes("thailand")) return "Asia/Bangkok";
  if (normalized.includes("indonesia")) return "Asia/Makassar";
  if (normalized.includes("united arab emirates") || normalized.includes("uae")) return "Asia/Dubai";
  if (normalized.includes("france") || normalized.includes("italy") || normalized.includes("switzerland")) {
    return "Europe/Paris";
  }
  if (normalized.includes("united kingdom") || normalized.includes("uk")) return "Europe/London";
  if (normalized.includes("singapore")) return "Asia/Singapore";
  return "Asia/Kolkata";
}

function computeAllocatedCategories(groupBudget, allocationPrefs) {
  const categories = [
    { category: "ACCOMMODATION", weight: allocationPrefs?.accommodationPct ?? 35 },
    { category: "FOOD", weight: allocationPrefs?.foodPct ?? 20 },
    { category: "TRANSPORTATION", weight: allocationPrefs?.transportPct ?? 20 },
    { category: "ACTIVITIES", weight: allocationPrefs?.activitiesPct ?? 15 },
    { category: "SHOPPING", weight: allocationPrefs?.shoppingPct ?? 5 },
    { category: "EMERGENCY_FUND", weight: allocationPrefs?.emergencyPct ?? 5 },
  ];
  const amounts = allocateWeightedMinor(majorToMinor(groupBudget), categories.map(({ weight }) => weight));
  return categories.map(({ category }, index) => ({ category, allocatedAmount: amounts[index] / 100 }));
}

export const tripService = {
  async listTrips(userId, rawQuery = {}) {
    const query = tripListQuerySchema.parse(rawQuery);
    const statusFilter =
      query.status && query.status !== "ALL" ? tripStatusSchema.parse(query.status) : "ALL";

    const sortMap = {
      budget: "totalBudget",
      updated: "updatedAt",
      created: "createdAt",
      startDate: "startDate",
    };

    const result = await tripRepository.listForUser(userId, {
      status: statusFilter,
      search: query.q,
      sort: sortMap[query.sort] || "startDate",
      page: query.page,
      limit: query.limit,
    });

    const tripIds = result.items.map((t) => t.id);
    const expenseSums =
      tripIds.length > 0
        ? await prisma.expense.groupBy({
            by: ["tripId"],
            where: { tripId: { in: tripIds } },
            _sum: { convertedAmount: true },
          })
        : [];
    const spentMap = new Map(
      expenseSums.map((s) => [s.tripId, normalizeDecimal(s._sum.convertedAmount || 0)])
    );

    return {
      ...result,
      items: result.items.map((t) => ({
        ...t,
        actualSpent: spentMap.get(t.id) || 0,
      })),
    };
  },

  async createTrip(userId, rawInput, { idempotencyKey = null } = {}) {
    if (idempotencyKey?.length > 200) throw new BadRequestError("The idempotency key is too long.");
    const creationKey = idempotencyKey ? hashToken(JSON.stringify([userId, idempotencyKey])) : null;
    if (creationKey) {
      const existing = await tripRepository.findByCreationKey(userId, creationKey);
      if (existing) return existing;
    }

    const data = tripCreateSchema.parse(rawInput);
    const startDate = new Date(data.startDate);
    const endDate = new Date(data.endDate);
    const durationDays = calculateDurationDays(startDate, endDate);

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
    let originCountry = data.originCountry ?? null;
    if (originLat === null || originLng === null) {
      const geoOrigin = await geocodeLocation(data.originName);
      if (geoOrigin) {
        originLat = geoOrigin.latitude;
        originLng = geoOrigin.longitude;
        originCountry = originCountry || geoOrigin.country || null;
      }
    }

    let returnLat = data.returnLat ?? null;
    let returnLng = data.returnLng ?? null;
    const returnName = data.returnLocationName?.trim() || null;
    if (returnName && (returnLat === null || returnLng === null)) {
      const geoReturn = await geocodeLocation(returnName);
      if (geoReturn) {
        returnLat = geoReturn.latitude;
        returnLng = geoReturn.longitude;
      }
    }

    const requiredReturnDate = data.requiredReturnDate ? new Date(data.requiredReturnDate) : null;

    const totalTravellers = data.adultsCount + data.childrenCount;
    const groupBudget = data.isPerPersonBudget
      ? roundMoney(mulMoney(data.totalBudget, totalTravellers))
      : roundMoney(data.totalBudget);
    if (groupBudget > MAX_BUDGET_MAJOR) throw new BadRequestError("Group budget is outside the supported range.");

    const searchToken = data.destinationCity || data.destinationName.split(",")[0];
    const matchedDest = await prisma.destination.findFirst({
      where: {
        OR: [
          { name: { contains: searchToken, mode: "insensitive" } },
          { city: { contains: searchToken, mode: "insensitive" } },
        ],
      },
      select: { id: true, coverImage: true },
    });

    const title =
      data.title ||
      `${data.destinationCity || data.destinationName.split(",")[0]} ${durationDays}-Day Escape`;
    const timezone = data.timezone || inferTimezone(destCountry);

    const destinations = [
      {
        name: data.destinationName,
        city: destCity,
        country: destCountry,
        latitude: destLat,
        longitude: destLng,
        timezone,
      },
      ...(Array.isArray(data.additionalDestinations)
        ? data.additionalDestinations
            .map((stop) => (typeof stop === "string" ? { name: stop } : stop))
            .filter((s) => s?.name)
        : []),
    ];

    const trip = await tripRepository.createWithDefaults({
      data: {
        title,
        coverImage:
          matchedDest?.coverImage ||
          DEFAULT_COVER_IMAGES[Math.floor(Math.random() * DEFAULT_COVER_IMAGES.length)],
        originName: data.originName,
        originLocationType: data.originLocationType || "HOME",
        originCountry,
        originLat,
        originLng,
        returnLocationName: returnName,
        returnLat,
        returnLng,
        destinationName: data.destinationName,
        destinationCountry: destCountry,
        destinationCity: destCity,
        destinationLat: destLat,
        destinationLng: destLng,
        additionalDestinations: data.additionalDestinations || [],
        isRoundTrip: data.isRoundTrip,
        startDate,
        endDate,
        timezone,
        localStartDate: data.startDate.slice(0, 10),
        localEndDate: data.endDate.slice(0, 10),
        flexibleDates: data.flexibleDates,
        durationDays,
        originDepartureTime: data.originDepartureTime || null,
        arrivalTime: data.arrivalTime || null,
        departureTime: data.departureTime || null,
        requiredReturnDate,
        requiredReturnTime: data.requiredReturnTime || null,
        travellerType: data.travellerType,
        adultsCount: data.adultsCount,
        childrenCount: data.childrenCount,
        totalBudget: groupBudget,
        currency: data.currency,
        isPerPersonBudget: data.isPerPersonBudget,
        travelStyle: data.travelStyle,
        includesTransport: data.includesTransport,
        includesAccommodation: data.includesAccommodation,
        allocationPrefs: data.allocationPrefs || {},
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
        preferredEndTime: data.preferredEndTime || null,
        preferredSleepTime: data.preferredSleepTime || null,
        unavailableSlots: data.unavailableSlots || [],
        mealPrefs: data.mealPrefs || {},
        additionalInstructions: data.additionalInstructions || null,
        status: data.status,
        ownerId: userId,
        creationKey,
        destinationId: matchedDest?.id || null,
      },
      destinations,
      budgetCategories: computeAllocatedCategories(groupBudget, data.allocationPrefs),
      reservations: data.existingReservations,
    }).catch(async (error) => {
      if (!creationKey || error?.code !== "P2002") throw error;
      const existing = await tripRepository.findByCreationKey(userId, creationKey);
      if (!existing) throw error;
      return existing;
    });

    await recordAuditLog({
      tripId: trip.id,
      userId,
      action: "TRIP_CREATED",
      entityType: "TRIP",
      entityId: trip.id,
      details: { title: trip.title, destination: trip.destinationName, status: trip.status },
    });

    return trip;
  },

  async getTrip(tripId, _userId) {
    const { role } = await requireTripAccess(tripId, "VIEWER");
    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        owner: { select: { id: true, name: true, email: true, image: true } },
        members: {
          include: { user: { select: { id: true, name: true, email: true, image: true } } },
        },
        destinations: { orderBy: { orderIndex: "asc" } },
        reservations: { orderBy: { createdAt: "asc" } },
        days: {
          orderBy: { dayNumber: "asc" },
          include: {
            activities: { orderBy: { sortOrder: "asc" } },
            routeSegments: { orderBy: { sortOrder: "asc" } },
          },
        },
        budget: true,
        budgetCategories: true,
        expenses: {
          orderBy: { expenseDate: "desc" },
          include: {
            paidBy: { select: { id: true, name: true, image: true } },
            splits: {
              include: { user: { select: { id: true, name: true, image: true } } },
            },
          },
        },
      },
    });

    return {
      role,
      trip: {
        ...mapTripSummaryDto(trip),
        days: trip.days.map((d) => ({
          ...d,
          estimatedCost: normalizeDecimal(d.estimatedCost),
          activities: d.activities.map((a) => ({
            ...a,
            estimatedCost: normalizeDecimal(a.estimatedCost),
            estimatedCostMinor: normalizeBigInt(a.estimatedCostMinor) || majorToMinor(a.estimatedCost),
          })),
        })),
        budgetCategories: trip.budgetCategories.map((b) => ({
          ...b,
          allocatedAmount: normalizeDecimal(b.allocatedAmount),
          allocatedMinor: normalizeBigInt(b.allocatedMinor) || majorToMinor(b.allocatedAmount),
        })),
        expenses: trip.expenses.map((e) => ({
          ...e,
          amount: normalizeDecimal(e.amount),
          amountMinor: normalizeBigInt(e.amountMinor) || majorToMinor(e.amount),
          convertedAmount: normalizeDecimal(e.convertedAmount),
          convertedAmountMinor:
            normalizeBigInt(e.convertedAmountMinor) || majorToMinor(e.convertedAmount),
          exchangeRate: Number(e.exchangeRate),
          splits: e.splits.map((s) => ({
            ...s,
            owedAmount: normalizeDecimal(s.owedAmount),
            owedAmountMinor: normalizeBigInt(s.owedAmountMinor) || majorToMinor(s.owedAmount),
            shareValue: Number(s.shareValue),
          })),
        })),
      },
    };
  },

  async updateTrip(tripId, userId, rawInput) {
    const { trip } = await requireTripAccess(tripId, "EDITOR");
    const parsed = tripUpdateSchema.parse(rawInput);

    const {
      expectedVersion,
      startDate,
      endDate,
      requiredReturnDate,
      allocationPrefs,
      existingReservations,
      ...fields
    } = parsed;
    const patchData = {
      ...fields,
      ...(allocationPrefs !== undefined ? { allocationPrefs } : {}),
      ...(requiredReturnDate !== undefined
        ? { requiredReturnDate: requiredReturnDate ? new Date(requiredReturnDate) : null }
        : {}),
    };

    if (fields.originName && (fields.originLat === undefined || fields.originLng === undefined)) {
      const geoOrigin = await geocodeLocation(fields.originName);
      if (geoOrigin) {
        patchData.originLat = geoOrigin.latitude;
        patchData.originLng = geoOrigin.longitude;
        if (!fields.originCountry && geoOrigin.country) {
          patchData.originCountry = geoOrigin.country;
        }
      }
    }
    if (fields.returnLocationName && (fields.returnLat === undefined || fields.returnLng === undefined)) {
      const geoReturn = await geocodeLocation(fields.returnLocationName);
      if (geoReturn) {
        patchData.returnLat = geoReturn.latitude;
        patchData.returnLng = geoReturn.longitude;
      }
    }

    if (
      fields.totalBudget !== undefined ||
      fields.isPerPersonBudget !== undefined ||
      fields.adultsCount !== undefined ||
      fields.childrenCount !== undefined
    ) {
      const nextAdults = fields.adultsCount ?? trip.adultsCount ?? 1;
      const nextChildren = fields.childrenCount ?? trip.childrenCount ?? 0;
      const nextIsPerPerson = fields.isPerPersonBudget ?? trip.isPerPersonBudget ?? false;
      const prevTravellers = Math.max(1, (trip.adultsCount ?? 1) + (trip.childrenCount ?? 0));
      const baseInputBudget =
        fields.totalBudget !== undefined
          ? fields.totalBudget
          : trip.isPerPersonBudget
            ? Number(trip.totalBudget) / prevTravellers
            : Number(trip.totalBudget);
      const nextGroupBudget = nextIsPerPerson
        ? roundMoney(mulMoney(baseInputBudget, Math.max(1, nextAdults + nextChildren)))
        : roundMoney(baseInputBudget);
      if (nextGroupBudget > MAX_BUDGET_MAJOR) {
        throw new BadRequestError("Group budget is outside the supported range.");
      }
      patchData.totalBudget = nextGroupBudget;
    }

    if (startDate !== undefined || endDate !== undefined) {
      const start = startDate === undefined ? trip.startDate : new Date(startDate);
      const end = endDate === undefined ? trip.endDate : new Date(endDate);
      if (end < start) {
        throw new BadRequestError("Return date cannot precede departure date.");
      }
      patchData.startDate = start;
      patchData.endDate = end;
      patchData.localStartDate = start.toISOString().slice(0, 10);
      patchData.localEndDate = end.toISOString().slice(0, 10);
      patchData.durationDays = calculateDurationDays(start, end);
    }

    const effectiveDuration = patchData.durationDays ?? trip.durationDays;
    const effectiveArrival =
      patchData.arrivalTime !== undefined ? patchData.arrivalTime : trip.arrivalTime;
    const effectiveDeparture =
      patchData.departureTime !== undefined ? patchData.departureTime : trip.departureTime;
    if (
      effectiveDuration === 1 &&
      effectiveArrival &&
      effectiveDeparture &&
      effectiveDeparture <= effectiveArrival
    ) {
      throw new BadRequestError(
        "Leaving time must be later than arrival time on a single-day trip."
      );
    }

    const nextEffectiveAllocation = allocationPrefs ?? trip.allocationPrefs;
    const budgetChanged =
      allocationPrefs !== undefined || patchData.totalBudget !== undefined;

    const updated = await tripRepository.updateOptimistic(
      tripId,
      expectedVersion ?? trip.version,
      patchData,
      {
        reservations: existingReservations,
        budgetCategories: budgetChanged
          ? computeAllocatedCategories(patchData.totalBudget ?? Number(trip.totalBudget), nextEffectiveAllocation)
          : undefined,
      }
    );

    await recordAuditLog({
      tripId,
      userId,
      action: "TRIP_UPDATED",
      entityType: "TRIP",
      entityId: tripId,
      details: { updatedFields: Object.keys(fields) },
    });

    return updated;
  },

  async duplicateTrip(tripId, userId) {
    await requireTripAccess(tripId, "VIEWER");
    const source = await prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        destinations: { orderBy: { orderIndex: "asc" } },
        budgetCategories: true,
        days: {
          orderBy: { dayNumber: "asc" },
          include: { activities: { orderBy: { sortOrder: "asc" } } },
        },
      },
    });

    const cloned = await prisma.$transaction(async (tx) => {
      const created = await tx.trip.create({
        data: {
          title: `${source.title} (Copy)`,
          summary: source.summary,
          coverImage: source.coverImage,
          originName: source.originName,
          originLocationType: source.originLocationType,
          originCountry: source.originCountry,
          originLat: source.originLat,
          originLng: source.originLng,
          returnLocationName: source.returnLocationName,
          returnLat: source.returnLat,
          returnLng: source.returnLng,
          destinationName: source.destinationName,
          destinationCountry: source.destinationCountry,
          destinationCity: source.destinationCity,
          destinationLat: source.destinationLat,
          destinationLng: source.destinationLng,
          additionalDestinations: source.additionalDestinations,
          isRoundTrip: source.isRoundTrip,
          startDate: source.startDate,
          endDate: source.endDate,
          timezone: source.timezone,
          localStartDate: source.localStartDate,
          localEndDate: source.localEndDate,
          flexibleDates: source.flexibleDates,
          durationDays: source.durationDays,
          travellerType: source.travellerType,
          adultsCount: source.adultsCount,
          childrenCount: source.childrenCount,
          totalBudget: source.totalBudget,
          totalBudgetMinor: source.totalBudgetMinor,
          estimatedTotalCost: source.estimatedTotalCost,
          estimatedTotalMinor: source.estimatedTotalMinor,
          currency: source.currency,
          isPerPersonBudget: source.isPerPersonBudget,
          travelStyle: source.travelStyle,
          includesTransport: source.includesTransport,
          includesAccommodation: source.includesAccommodation,
          allocationPrefs: source.allocationPrefs,
          interests: source.interests,
          transportModes: source.transportModes,
          accommodationPrefs: source.accommodationPrefs,
          pace: source.pace,
          dietaryPrefs: source.dietaryPrefs,
          mustVisit: source.mustVisit,
          placesToAvoid: source.placesToAvoid,
          maxDailyTravelMinutes: source.maxDailyTravelMinutes,
          preferredWakeTime: source.preferredWakeTime,
          preferredEndTime: source.preferredEndTime,
          preferredSleepTime: source.preferredSleepTime,
          unavailableSlots: source.unavailableSlots,
          mealPrefs: source.mealPrefs,
          originDepartureTime: source.originDepartureTime,
          arrivalTime: source.arrivalTime,
          departureTime: source.departureTime,
          requiredReturnDate: source.requiredReturnDate,
          requiredReturnTime: source.requiredReturnTime,
          additionalInstructions: source.additionalInstructions,
          status: "PLANNING",
          ownerId: userId,
          destinationId: source.destinationId,
        },
      });

      await tx.tripMember.create({
        data: { tripId: created.id, userId, role: "OWNER" },
      });

      const budget = await tx.budget.create({
        data: {
          tripId: created.id,
          plannedMinor: created.totalBudgetMinor,
          estimatedMinor: created.estimatedTotalMinor,
          currency: created.currency,
          isPerPerson: created.isPerPersonBudget,
          includesTransport: created.includesTransport,
          includesAccommodation: created.includesAccommodation,
        },
      });

      if (source.budgetCategories.length > 0) {
        await tx.budgetCategory.createMany({
          data: source.budgetCategories.map((c) => ({
            tripId: created.id,
            budgetId: budget.id,
            category: c.category,
            allocatedAmount: c.allocatedAmount,
            allocatedMinor: c.allocatedMinor,
            warningThreshold: c.warningThreshold,
          })),
        });
      }

      if (source.destinations.length > 0) {
        await tx.tripDestination.createMany({
          data: source.destinations.map((d) => ({
            tripId: created.id,
            placeReferenceId: d.placeReferenceId,
            name: d.name,
            city: d.city,
            country: d.country,
            latitude: d.latitude,
            longitude: d.longitude,
            timezone: d.timezone,
            orderIndex: d.orderIndex,
            isPrimary: d.isPrimary,
          })),
        });
      }

      for (const day of source.days) {
        const clonedDay = await tx.itineraryDay.create({
          data: {
            tripId: created.id,
            dayNumber: day.dayNumber,
            date: day.date,
            localDate: day.localDate,
            timezone: day.timezone,
            title: day.title,
            description: day.description,
            estimatedCost: day.estimatedCost,
            estimatedTravelTimeMin: day.estimatedTravelTimeMin,
            routeDistanceKm: day.routeDistanceKm,
            routeDurationMin: day.routeDurationMin,
          },
        });
        if (day.activities.length > 0) {
          await tx.activity.createMany({
            data: day.activities.map((a) => ({
              dayId: clonedDay.id,
              tripId: created.id,
              placeReferenceId: a.placeReferenceId,
              title: a.title,
              description: a.description,
              activityType: a.activityType,
              placeId: a.placeId,
              locationName: a.locationName,
              address: a.address,
              latitude: a.latitude,
              longitude: a.longitude,
              localDate: a.localDate,
              startTime: a.startTime,
              endTime: a.endTime,
              startMinute: a.startMinute,
              endMinute: a.endMinute,
              durationMinutes: a.durationMinutes,
              estimatedCost: a.estimatedCost,
              estimatedCostMinor: a.estimatedCostMinor,
              currency: a.currency,
              costBasis: a.costBasis,
              transportationMode: a.transportationMode,
              openingHours: a.openingHours,
              openingHoursStatus: a.openingHoursStatus,
              verificationStatus: a.verificationStatus,
              sortOrder: a.sortOrder,
              timeSlot: a.timeSlot,
            })),
          });
        }
      }

      return created;
    });

    await recordAuditLog({
      tripId: cloned.id,
      userId,
      action: "TRIP_DUPLICATED",
      entityType: "TRIP",
      entityId: cloned.id,
      details: { sourceTripId: tripId },
    });

    return mapTripSummaryDto(cloned);
  },

  async archiveTrip(tripId, userId) {
    await requireTripAccess(tripId, "OWNER");
    const archived = await tripRepository.archiveTrip(tripId);
    await recordAuditLog({
      tripId,
      userId,
      action: "TRIP_ARCHIVED",
      entityType: "TRIP",
      entityId: tripId,
    });
    return archived;
  },

  async deleteTrip(tripId, userId) {
    const { trip } = await requireTripAccess(tripId, "OWNER");
    await recordAuditLog({
      userId,
      action: "TRIP_DELETED",
      entityType: "TRIP",
      entityId: tripId,
      details: { title: trip.title, destination: trip.destinationName },
    });
    await tripRepository.deleteTrip(tripId);
    return { deleted: true, id: tripId };
  },
};
