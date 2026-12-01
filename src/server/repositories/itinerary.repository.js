import { prisma } from "@/lib/db";
import { ConflictError } from "@/lib/errors";
import { majorToMinor, normalizeBigInt, normalizeDecimal } from "./base";

export function mapActivityDto(act) {
  if (!act) return null;
  const costMinor = normalizeBigInt(act.estimatedCostMinor) || majorToMinor(act.estimatedCost);
  return {
    ...act,
    estimatedCost: act.estimatedCost != null ? normalizeDecimal(act.estimatedCost) : costMinor / 100,
    estimatedCostMinor: costMinor,
  };
}

export function mapDayDto(day) {
  if (!day) return null;
  return {
    ...day,
    estimatedCost: normalizeDecimal(day.estimatedCost),
    activities: Array.isArray(day.activities) ? day.activities.map(mapActivityDto) : [],
    routeSegments: Array.isArray(day.routeSegments) ? day.routeSegments : [],
  };
}

export const itineraryRepository = {
  async findFullItinerary(tripId) {
    const [itinerary, days, versions, accommodations, transportSegments] = await Promise.all([
      prisma.itinerary.findUnique({ where: { tripId } }),
      prisma.itineraryDay.findMany({
        where: { tripId },
        orderBy: { dayNumber: "asc" },
        include: {
          activities: {
            orderBy: { sortOrder: "asc" },
            include: { placeReference: true },
          },
          routeSegments: {
            orderBy: { sortOrder: "asc" },
          },
        },
      }),
      prisma.itineraryVersion.findMany({
        where: { tripId },
        orderBy: { versionNumber: "desc" },
        take: 15,
        select: {
          id: true,
          versionNumber: true,
          label: true,
          createdById: true,
          createdAt: true,
        },
      }),
      prisma.accommodation.findMany({ where: { tripId }, orderBy: { checkInDate: "asc" } }),
      prisma.transportSegment.findMany({ where: { tripId }, orderBy: { createdAt: "asc" } }),
    ]);

    return {
      itinerary,
      days: days.map(mapDayDto),
      versions,
      accommodations: accommodations.map((a) => ({
        ...a,
        nightlyRateMinor: normalizeBigInt(a.nightlyRateMinor),
        totalCostMinor: normalizeBigInt(a.totalCostMinor),
      })),
      transportSegments: transportSegments.map((t) => ({
        ...t,
        estimatedFareMinor: normalizeBigInt(t.estimatedFareMinor),
      })),
    };
  },

  async claimTripVersionTx(tx, tripId, expectedVersion) {
    const claimed = await tx.trip.updateMany({
      where: { id: tripId, version: Number(expectedVersion) },
      data: { version: { increment: 1 } },
    });
    if (claimed.count === 0) {
      throw new ConflictError("Trip itinerary was updated concurrently. Refresh and try again.");
    }
  },

  async createVersionSnapshotTx(tx, { tripId, itineraryId = null, label, createdById = null }) {
    const latest = await tx.itineraryVersion.findFirst({
      where: { tripId },
      orderBy: { versionNumber: "desc" },
      select: { versionNumber: true },
    });
    const days = await tx.itineraryDay.findMany({
      where: { tripId },
      orderBy: { dayNumber: "asc" },
      include: {
        activities: { orderBy: { sortOrder: "asc" } },
      },
    });
    if (days.length === 0) return null;

    return tx.itineraryVersion.create({
      data: {
        tripId,
        itineraryId,
        versionNumber: (latest?.versionNumber || 0) + 1,
        label,
        createdById,
        snapshot: JSON.parse(JSON.stringify(days, (_key, value) =>
          typeof value === "bigint" ? value.toString() : value
        )),
      },
    });
  },
};
