import { prisma } from "./db";
import { roundMoney, sumMoney } from "./money";

export async function mutateItinerary(tripId, mutation) {
  return prisma.$transaction(async (tx) => {
    await tx.trip.update({
      where: { id: tripId },
      data: { version: { increment: 1 } },
      select: { id: true },
    });
    const result = await mutation(tx);
    await recalculateTripCosts(tripId, tx);
    return result;
  }, { timeout: 15_000 });
}

/**
 * Recalculate estimated costs for every day in a trip and the overall trip total.
 */
export async function recalculateTripCosts(tripId, db) {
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
    const dayCost = roundMoney(sumMoney(day.activities.map((a) => Number(a.estimatedCost))));
    tripTotal = roundMoney(tripTotal + dayCost);
    await db.itineraryDay.update({
      where: { id: day.id },
      data: { estimatedCost: dayCost },
    });
  }

  await db.trip.update({
    where: { id: tripId },
    data: {
      estimatedTotalCost: tripTotal,
    },
  });

  return tripTotal;
}
