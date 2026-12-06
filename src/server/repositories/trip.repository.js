import { prisma } from "@/lib/db";
import { BadRequestError, ConflictError } from "@/lib/errors";
import { lockTripWrites, majorToMinor, normalizeBigInt, normalizeDecimal } from "./base";

export function mapTripSummaryDto(trip) {
  if (!trip) return null;
  const budgetMinor = normalizeBigInt(trip.totalBudgetMinor) || majorToMinor(trip.totalBudget);
  const estMinor = normalizeBigInt(trip.estimatedTotalMinor) || majorToMinor(trip.estimatedTotalCost);
  const { creationKey, shareToken, ...summary } = trip;
  return {
    ...summary,
    totalBudget: trip.totalBudget != null ? normalizeDecimal(trip.totalBudget) : budgetMinor / 100,
    totalBudgetMinor: budgetMinor,
    estimatedTotalCost:
      trip.estimatedTotalCost != null ? normalizeDecimal(trip.estimatedTotalCost) : estMinor / 100,
    estimatedTotalMinor: estMinor,
    budget: trip.budget
      ? {
          ...trip.budget,
          plannedMinor: normalizeBigInt(trip.budget.plannedMinor),
          estimatedMinor: normalizeBigInt(trip.budget.estimatedMinor),
          actualMinor: normalizeBigInt(trip.budget.actualMinor),
        }
      : undefined,
  };
}

function reservationValues(reservation) {
  const detailsJson = {};
  if (reservation.notes) detailsJson.notes = reservation.notes;
  if (reservation.date) detailsJson.date = reservation.date;
  if (reservation.time) detailsJson.time = reservation.time;
  if (reservation.address) detailsJson.address = reservation.address;
  return {
    entityType: reservation.entityType,
    title: reservation.title,
    provider: reservation.provider || null,
    confirmationCode: reservation.confirmationCode || null,
    referenceUrl: reservation.referenceUrl || null,
    detailsJson: Object.keys(detailsJson).length > 0 ? detailsJson : undefined,
  };
}

function tripDestinationRows(trip, destinations) {
  return destinations.map((place, orderIndex) => ({
    tripId: trip.id,
    placeReferenceId: place.placeReferenceId ?? null,
    name: place.name,
    city: place.city ?? null,
    country: place.country ?? null,
    latitude: place.latitude ?? null,
    longitude: place.longitude ?? null,
    timezone: place.timezone ?? trip.timezone,
    orderIndex,
    isPrimary: orderIndex === 0,
  }));
}

export const tripRepository = {
  async findByCreationKey(ownerId, creationKey) {
    const trip = await prisma.trip.findUnique({ where: { creationKey, ownerId } });
    return mapTripSummaryDto(trip);
  },

  async findByIdWithMembers(tripId) {
    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        owner: { select: { id: true, name: true, email: true, image: true } },
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, image: true } },
          },
          orderBy: { joinedAt: "asc" },
        },
        destinations: { orderBy: { orderIndex: "asc" } },
        budget: true,
        budgetCategories: true,
        itinerary: true,
      },
    });
    if (!trip) return null;
    return {
      ...mapTripSummaryDto(trip),
      budgetCategories: trip.budgetCategories.map((c) => ({
        ...c,
        allocatedAmount: normalizeDecimal(c.allocatedAmount),
        allocatedMinor: normalizeBigInt(c.allocatedMinor) || majorToMinor(c.allocatedAmount),
      })),
    };
  },

  async listForUser(userId, { status, search, sort = "startDate", page = 1, limit = 20 } = {}) {
    const where = {
      OR: [{ ownerId: userId }, { members: { some: { userId } } }],
      ...(status && status !== "ALL"
        ? { status }
        : { status: { not: "ARCHIVED" } }),
      ...(search
        ? {
            AND: [{
              OR: [
                { title: { contains: search, mode: "insensitive" } },
                { destinationName: { contains: search, mode: "insensitive" } },
                { originName: { contains: search, mode: "insensitive" } },
              ],
            }],
          }
        : {}),
    };

    const sortFields = {
      updatedAt: { updatedAt: "desc" },
      createdAt: { createdAt: "desc" },
      totalBudget: { totalBudget: "desc" },
    };
    const orderBy = [sortFields[sort] ?? { startDate: "asc" }, { id: "asc" }];

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
    const skip = (safePage - 1) * safeLimit;

    const [total, items] = await Promise.all([
      prisma.trip.count({ where }),
      prisma.trip.findMany({
        where,
        orderBy,
        skip,
        take: safeLimit,
        include: {
          owner: { select: { id: true, name: true, image: true } },
          members: {
            take: 5,
            orderBy: { joinedAt: "asc" },
            select: { id: true, userId: true, role: true, user: { select: { id: true, name: true, image: true } } },
          },
          _count: { select: { days: true, activities: true, expenses: true } },
        },
      }),
    ]);

    const memberships = items.length ? await prisma.tripMember.findMany({
      where: { userId, tripId: { in: items.map(({ id }) => id) } },
      select: { tripId: true, role: true },
    }) : [];
    const roles = new Map(memberships.map(({ tripId, role }) => [tripId, role]));
    return {
      items: items.map((trip) => ({
        ...mapTripSummaryDto(trip),
        currentUserRole: trip.ownerId === userId ? "OWNER" : roles.get(trip.id) || "VIEWER",
      })),
      total,
      page: safePage,
      limit: safeLimit,
    };
  },

  async createWithDefaults({ data, destinations = [], budgetCategories = [], reservations = [] }) {
    const totalBudgetMinor = BigInt(majorToMinor(data.totalBudget));
    return prisma.$transaction(async (tx) => {
      const trip = await tx.trip.create({
        data: {
          ...data,
          totalBudgetMinor,
          estimatedTotalMinor: BigInt(0),
        },
      });

      await tx.tripMember.create({
        data: {
          tripId: trip.id,
          userId: trip.ownerId,
          role: "OWNER",
        },
      });

      const budget = await tx.budget.create({
        data: {
          tripId: trip.id,
          plannedMinor: totalBudgetMinor,
          estimatedMinor: BigInt(0),
          actualMinor: BigInt(0),
          currency: trip.currency,
          isPerPerson: trip.isPerPersonBudget,
          includesTransport: trip.includesTransport,
          includesAccommodation: trip.includesAccommodation,
          allocationPrefs: trip.allocationPrefs ?? {},
        },
      });

      if (destinations.length > 0) {
        await tx.tripDestination.createMany({ data: tripDestinationRows(trip, destinations) });
      }

      if (reservations.length > 0) {
        await tx.reservationReference.createMany({
          data: reservations.map((reservation) => ({ tripId: trip.id, ...reservationValues(reservation) })),
        });
      }

      if (budgetCategories.length > 0) {
        await tx.budgetCategory.createMany({
          data: budgetCategories.map((c) => ({
            tripId: trip.id,
            budgetId: budget.id,
            category: c.category,
            allocatedAmount: c.allocatedAmount,
            allocatedMinor: BigInt(majorToMinor(c.allocatedAmount)),
            warningThreshold: c.warningThreshold ?? 80,
          })),
        });
      }

      await tx.itinerary.create({
        data: {
          tripId: trip.id,
          generationStatus: "UNVERIFIED",
        },
      });

      return mapTripSummaryDto(trip);
    });
  },

  async updateOptimistic(tripId, expectedVersion, patchData, { reservations, budgetCategories } = {}) {
    return prisma.$transaction(async (tx) => {
      await lockTripWrites(tx, tripId);
      const previous = await tx.trip.findUnique({ where: { id: tripId } });
      if (!previous || (expectedVersion != null && previous.version !== expectedVersion)) {
        throw new ConflictError("Trip was modified by another collaborator. Refresh and retry.");
      }

      if (patchData.currency && patchData.currency !== previous.currency) {
        const [expenses, settlements] = await Promise.all([
          tx.expense.count({ where: { tripId } }),
          tx.settlement.count({ where: { tripId } }),
        ]);
        if (expenses || settlements) {
          throw new BadRequestError("Trip currency is locked once expenses or settlements are recorded.");
        }
      }

      const nextPatch = {
        ...patchData,
        ...(patchData.totalBudget !== undefined
          ? { totalBudgetMinor: BigInt(majorToMinor(patchData.totalBudget)) }
          : {}),
        ...(patchData.destinationName && patchData.destinationName !== previous.destinationName
          ? { destinationId: null }
          : {}),
      };
      const updated = await tx.trip.update({
        where: { id: tripId },
        data: { ...nextPatch, version: { increment: 1 } },
      });

      const budgetFields = ["totalBudget", "currency", "isPerPersonBudget", "includesTransport", "includesAccommodation", "allocationPrefs"];
      if (budgetFields.some((field) => field in nextPatch) || budgetCategories?.length) {
        const budgetData = {
          plannedMinor: BigInt(majorToMinor(updated.totalBudget)),
          currency: updated.currency,
          isPerPerson: updated.isPerPersonBudget,
          includesTransport: updated.includesTransport,
          includesAccommodation: updated.includesAccommodation,
          allocationPrefs: updated.allocationPrefs,
        };
        const budget = await tx.budget.upsert({
          where: { tripId },
          update: { ...budgetData, version: { increment: 1 } },
          create: { tripId, ...budgetData },
        });
        for (const category of budgetCategories || []) {
          const amounts = {
            allocatedAmount: category.allocatedAmount,
            allocatedMinor: BigInt(majorToMinor(category.allocatedAmount)),
          };
          await tx.budgetCategory.upsert({
            where: { tripId_category: { tripId, category: category.category } },
            update: { budgetId: budget.id, ...amounts },
            create: { tripId, budgetId: budget.id, category: category.category, ...amounts },
          });
        }
      }

      const destinationFields = ["destinationName", "destinationCity", "destinationCountry", "destinationLat", "destinationLng", "timezone", "additionalDestinations"];
      if (destinationFields.some((field) =>
        JSON.stringify(updated[field]) !== JSON.stringify(previous[field])
      )) {
        const primary = {
          name: updated.destinationName,
          city: updated.destinationCity,
          country: updated.destinationCountry,
          latitude: updated.destinationLat,
          longitude: updated.destinationLng,
        };
        const stops = Array.isArray(updated.additionalDestinations)
          ? updated.additionalDestinations.map((stop) => typeof stop === "string" ? { name: stop } : stop)
            .filter((stop) => typeof stop?.name === "string" && stop.name.trim())
          : [];
        await tx.tripDestination.deleteMany({ where: { tripId } });
        await tx.tripDestination.createMany({ data: tripDestinationRows(updated, [primary, ...stops]) });
      }

      if (reservations) {
        const retainedIds = reservations.flatMap((reservation) => reservation.id ? [reservation.id] : []);
        await tx.reservationReference.deleteMany({
          where: { tripId, entityId: null, id: { notIn: retainedIds } },
        });
        for (const reservation of reservations) {
          const values = reservationValues(reservation);
          if (reservation.id) {
            const result = await tx.reservationReference.updateMany({
              where: { id: reservation.id, tripId },
              data: values,
            });
            if (!result.count) throw new ConflictError("A reservation changed. Reload the trip and try again.");
          } else {
            await tx.reservationReference.create({ data: { tripId, ...values } });
          }
        }
      }

      return mapTripSummaryDto(updated);
    }, { maxWait: 5000, timeout: 15000 });
  },

  async archiveTrip(tripId) {
    const updated = await prisma.trip.update({
      where: { id: tripId },
      data: {
        status: "ARCHIVED",
        archivedAt: new Date(),
        version: { increment: 1 },
      },
    });
    return mapTripSummaryDto(updated);
  },

  async deleteTrip(tripId) {
    return prisma.trip.delete({ where: { id: tripId } });
  },
};
