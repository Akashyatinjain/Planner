import { prisma } from "@/lib/db";
import { ConflictError } from "@/lib/errors";
import { majorToMinor, normalizeBigInt, normalizeDecimal } from "./base";

export function mapTripSummaryDto(trip) {
  if (!trip) return null;
  const budgetMinor = normalizeBigInt(trip.totalBudgetMinor) || majorToMinor(trip.totalBudget);
  const estMinor = normalizeBigInt(trip.estimatedTotalMinor) || majorToMinor(trip.estimatedTotalCost);
  return {
    ...trip,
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

export const tripRepository = {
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
            OR: [
              { title: { contains: search, mode: "insensitive" } },
              { destinationName: { contains: search, mode: "insensitive" } },
              { originName: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const orderBy =
      sort === "updatedAt"
        ? { updatedAt: "desc" }
        : sort === "createdAt"
          ? { createdAt: "desc" }
          : { startDate: "asc" };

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
            include: { user: { select: { id: true, name: true, image: true } } },
          },
          _count: { select: { days: true, activities: true, expenses: true } },
        },
      }),
    ]);

    return {
      items: items.map(mapTripSummaryDto),
      total,
      page: safePage,
      limit: safeLimit,
    };
  },

  async createWithDefaults({ data, destinations = [], budgetCategories = [] }) {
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
        await tx.tripDestination.createMany({
          data: destinations.map((d, idx) => ({
            tripId: trip.id,
            placeReferenceId: d.placeReferenceId ?? null,
            name: d.name,
            city: d.city ?? null,
            country: d.country ?? null,
            latitude: d.latitude ?? null,
            longitude: d.longitude ?? null,
            timezone: d.timezone ?? trip.timezone,
            orderIndex: idx,
            isPrimary: idx === 0,
          })),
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

  async updateOptimistic(tripId, expectedVersion, patchData) {
    return prisma.$transaction(async (tx) => {
      if (expectedVersion !== undefined && expectedVersion !== null) {
        const res = await tx.trip.updateMany({
          where: { id: tripId, version: Number(expectedVersion) },
          data: {
            ...patchData,
            ...(patchData.totalBudget !== undefined
              ? { totalBudgetMinor: BigInt(majorToMinor(patchData.totalBudget)) }
              : {}),
            version: { increment: 1 },
          },
        });
        if (res.count === 0) {
          throw new ConflictError("Trip was modified by another collaborator. Refresh and retry.");
        }
      } else {
        await tx.trip.update({
          where: { id: tripId },
          data: {
            ...patchData,
            ...(patchData.totalBudget !== undefined
              ? { totalBudgetMinor: BigInt(majorToMinor(patchData.totalBudget)) }
              : {}),
            version: { increment: 1 },
          },
        });
      }

      if (patchData.totalBudget !== undefined) {
        const plannedMinor = BigInt(majorToMinor(patchData.totalBudget));
        await tx.budget.updateMany({
          where: { tripId },
          data: { plannedMinor, version: { increment: 1 } },
        });
      }

      const updated = await tx.trip.findUnique({ where: { id: tripId } });
      return mapTripSummaryDto(updated);
    });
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
