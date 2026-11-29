import { prisma } from "@/lib/db";
import { roundMoney, sumMoney } from "./money";
import { majorToMinor } from "@/server/repositories/base";
import { ConflictError } from "@/lib/errors";

export async function mutateItinerary(tripId, mutation, { expectedTripVersion = null } = {}) {
  return prisma.$transaction(
    async (tx) => {
      if (expectedTripVersion !== null && expectedTripVersion !== undefined) {
        const res = await tx.trip.updateMany({
          where: { id: tripId, version: Number(expectedTripVersion) },
          data: { version: { increment: 1 } },
        });
        if (res.count === 0) {
          throw new ConflictError("Trip itinerary was updated concurrently. Refresh and try again.");
        }
      } else {
        await tx.trip.update({
          where: { id: tripId },
          data: { version: { increment: 1 } },
          select: { id: true },
        });
      }

      const result = await mutation(tx);
      await recalculateTripCosts(tripId, tx);
      return result;
    },
    { timeout: 15_000 }
  );
}

/**
 * Recalculate estimated costs deterministically across every day, overall trip, and Budget minor totals.
 */
export async function recalculateTripCosts(tripId, db = prisma) {
  const days = await db.itineraryDay.findMany({
    where: { tripId },
    include: {
      activities: {
        select: { estimatedCost: true },
      },
    },
  });

  let tripTotal = 0;
  for (const day of days) {
    const dayCost = roundMoney(sumMoney(day.activities.map((a) => Number(a.estimatedCost || 0))));
    tripTotal = roundMoney(tripTotal + dayCost);
    await db.itineraryDay.update({
      where: { id: day.id },
      data: { estimatedCost: dayCost },
    });
  }

  const tripTotalMinor = BigInt(majorToMinor(tripTotal));
  await db.trip.update({
    where: { id: tripId },
    data: {
      estimatedTotalCost: tripTotal,
      estimatedTotalMinor: tripTotalMinor,
    },
  });

  await db.budget
    .updateMany({
      where: { tripId },
      data: { estimatedMinor: tripTotalMinor },
    })
    .catch(() => {});

  return tripTotal;
}
