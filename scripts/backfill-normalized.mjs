import { PrismaClient } from "@prisma/client";
import Decimal from "decimal.js";

const prisma = new PrismaClient();

function toMinor(val) {
  if (val === null || val === undefined) return BigInt(0);
  return BigInt(new Decimal(String(val)).times(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toFixed(0));
}

async function backfill() {
  const users = await prisma.user.findMany({ include: { preference: true } });
  let usersBackfilled = 0;

  for (const user of users) {
    if (!user.preference) {
      await prisma.userPreference.create({
        data: {
          userId: user.id,
          preferredCurrency: user.preferredCurrency,
          preferredLanguage: user.preferredLanguage,
          homeCity: user.homeCity,
          defaultBudgetMinor: user.defaultBudget != null ? toMinor(user.defaultBudget) : null,
          travelInterests: user.travelInterests,
          preferredTransport: user.preferredTransport,
          dietaryPreferences: user.dietaryPreferences,
          accommodationPrefs: user.accommodationPrefs,
          notificationPrefs: user.notificationPrefs ?? undefined,
        },
      });
      usersBackfilled += 1;
    }
  }

  const trips = await prisma.trip.findMany({
    include: {
      budget: true,
      itinerary: true,
      destinations: true,
      budgetCategories: true,
      expenses: { include: { splits: true } },
    },
  });

  let tripsBackfilled = 0;
  for (const trip of trips) {
    await prisma.$transaction(async (tx) => {
      const budgetMinor = toMinor(trip.totalBudget);
      const estMinor = toMinor(trip.estimatedTotalCost);

      await tx.trip.update({
        where: { id: trip.id },
        data: {
          totalBudgetMinor: budgetMinor,
          estimatedTotalMinor: estMinor,
          localStartDate: trip.localStartDate || trip.startDate.toISOString().slice(0, 10),
          localEndDate: trip.localEndDate || trip.endDate.toISOString().slice(0, 10),
        },
      });

      const budget =
        trip.budget ||
        (await tx.budget.create({
          data: {
            tripId: trip.id,
            plannedMinor: budgetMinor,
            estimatedMinor: estMinor,
            actualMinor: BigInt(0),
            currency: trip.currency,
            isPerPerson: trip.isPerPersonBudget,
            includesTransport: trip.includesTransport,
            includesAccommodation: trip.includesAccommodation,
          },
        }));

      for (const cat of trip.budgetCategories) {
        if (!cat.budgetId || cat.allocatedMinor === BigInt(0)) {
          await tx.budgetCategory.update({
            where: { id: cat.id },
            data: {
              budgetId: budget.id,
              allocatedMinor: toMinor(cat.allocatedAmount),
            },
          });
        }
      }

      if (!trip.itinerary) {
        await tx.itinerary.create({
          data: {
            tripId: trip.id,
            generationStatus: "ESTIMATED",
          },
        });
      }

      if (trip.destinations.length === 0) {
        await tx.tripDestination.create({
          data: {
            tripId: trip.id,
            name: trip.destinationName,
            city: trip.destinationCity,
            country: trip.destinationCountry,
            latitude: trip.destinationLat,
            longitude: trip.destinationLng,
            timezone: trip.timezone,
            arrivalDate: trip.startDate,
            departureDate: trip.endDate,
            orderIndex: 0,
            isPrimary: true,
          },
        });
      }

      for (const exp of trip.expenses) {
        await tx.expense.update({
          where: { id: exp.id },
          data: {
            amountMinor: toMinor(exp.amount),
            convertedAmountMinor: toMinor(exp.convertedAmount),
          },
        });
        for (const sp of exp.splits) {
          await tx.expenseSplit.update({
            where: { id: sp.id },
            data: { owedAmountMinor: toMinor(sp.owedAmount) },
          });
        }
      }
    });
    tripsBackfilled += 1;
  }

  console.log(JSON.stringify({ usersBackfilled, tripsBackfilled }));
}

backfill()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
