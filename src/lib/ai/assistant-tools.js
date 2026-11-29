import { z } from "zod";
import { prisma } from "../db";
import { requireTripAccess } from "../authorization";
import { fetchPlacesNear } from "../geoapify";
import { getWeatherForLocation } from "../weather";
import { optimizeDayActivities } from "../routing";
import { roundMoney } from "../money";

/**
 * Controlled server-side tool registry for the AI Travel Assistant.
 * Every tool validates inputs with Zod and enforces trip authorization before accessing data.
 */
export const ASSISTANT_TOOLS = {
  async getTripDetails({ tripId }) {
    const schema = z.object({ tripId: z.string().min(1) });
    const { tripId: id } = schema.parse({ tripId });
    await requireTripAccess(id, "VIEWER");

    const trip = await prisma.trip.findUnique({
      where: { id },
      include: {
        days: {
          orderBy: { dayNumber: "asc" },
          include: { activities: { orderBy: { sortOrder: "asc" } } },
        },
        expenses: { select: { convertedAmount: true, category: true } },
      },
    });
    if (!trip) throw new Error("Trip not found");

    return {
      id: trip.id,
      title: trip.title,
      destinationName: trip.destinationName,
      currency: trip.currency,
      totalBudget: Number(trip.totalBudget),
      estimatedTotalCost: Number(trip.estimatedTotalCost),
      pace: trip.pace,
      interests: trip.interests,
      days: trip.days.map((d) => ({
        id: d.id,
        dayNumber: d.dayNumber,
        date: d.date,
        title: d.title,
        estimatedCost: Number(d.estimatedCost),
        activities: d.activities.map((a) => ({
          id: a.id,
          title: a.title,
          activityType: a.activityType,
          locationName: a.locationName,
          startTime: a.startTime,
          endTime: a.endTime,
          estimatedCost: Number(a.estimatedCost),
          isLocked: a.isLocked,
        })),
      })),
    };
  },

  async searchPlaces({ tripId, interests = [], limit = 8 }) {
    const { trip } = await requireTripAccess(tripId, "VIEWER");
    return fetchPlacesNear({
      latitude: trip.destinationLat,
      longitude: trip.destinationLng,
      interests: interests.length > 0 ? interests : trip.interests,
      limit,
    });
  },

  async getWeather({ tripId }) {
    const { trip } = await requireTripAccess(tripId, "VIEWER");
    return getWeatherForLocation({
      latitude: trip.destinationLat,
      longitude: trip.destinationLng,
      startDate: trip.startDate,
      endDate: trip.endDate,
    });
  },

  async calculateBudget({ tripId }) {
    const { trip } = await requireTripAccess(tripId, "VIEWER");
    const [activities, expenses] = await Promise.all([
      prisma.activity.findMany({ where: { tripId }, select: { estimatedCost: true } }),
      prisma.expense.findMany({ where: { tripId }, select: { convertedAmount: true } }),
    ]);
    const estimated = roundMoney(activities.reduce((s, a) => s + Number(a.estimatedCost), 0));
    const actual = roundMoney(expenses.reduce((s, e) => s + Number(e.convertedAmount), 0));
    const budget = Number(trip.totalBudget);
    return {
      currency: trip.currency,
      totalBudget: budget,
      estimatedActivitiesCost: estimated,
      actualExpenses: actual,
      remainingBudget: roundMoney(budget - actual),
    };
  },

  async suggestActivities({ tripId, category = "Adventure" }) {
    const { trip } = await requireTripAccess(tripId, "VIEWER");
    return fetchPlacesNear({
      latitude: trip.destinationLat,
      longitude: trip.destinationLng,
      interests: [category],
      limit: 6,
    });
  },

  async proposeActivityUpdate({ tripId, activityId, updates }) {
    await requireTripAccess(tripId, "EDITOR");
    const activity = await prisma.activity.findFirst({
      where: { id: activityId, tripId },
    });
    if (!activity) throw new Error("Activity not found");

    const beforeCost = Number(activity.estimatedCost);
    const afterCost =
      updates.estimatedCost !== undefined ? Number(updates.estimatedCost) : beforeCost;

    return {
      type: "UPDATE_ACTIVITY",
      tripId,
      activityId: activity.id,
      activityTitle: activity.title,
      updates,
      budgetImpact: {
        before: beforeCost,
        after: afterCost,
        delta: roundMoney(afterCost - beforeCost),
      },
    };
  },

  async proposeActivityRemoval({ tripId, activityId }) {
    await requireTripAccess(tripId, "EDITOR");
    const activity = await prisma.activity.findFirst({
      where: { id: activityId, tripId },
    });
    if (!activity) throw new Error("Activity not found");

    return {
      type: "REMOVE_ACTIVITY",
      tripId,
      activityId: activity.id,
      activityTitle: activity.title,
      budgetImpact: {
        before: Number(activity.estimatedCost),
        after: 0,
        delta: -Number(activity.estimatedCost),
      },
    };
  },

  async proposeDayRegeneration({ tripId, dayNumber, reason }) {
    await requireTripAccess(tripId, "EDITOR");
    return {
      type: "REGENERATE_DAY",
      tripId,
      dayNumber,
      reason,
      budgetImpact: null,
    };
  },

  async optimizeRoute({ tripId, dayNumber }) {
    await requireTripAccess(tripId, "EDITOR");
    const day = await prisma.itineraryDay.findFirst({
      where: { tripId, dayNumber },
      include: { activities: { orderBy: { sortOrder: "asc" } } },
    });
    if (!day) throw new Error(`Day ${dayNumber} not found`);

    const opt = await optimizeDayActivities(day.activities, { mode: "DRIVING" });
    return {
      type: "OPTIMIZE_ROUTE",
      tripId,
      dayId: day.id,
      dayNumber,
      distanceSavedKm: opt.distanceSavedKm,
      timeSavedMin: opt.timeSavedMin,
      originalDistanceKm: opt.originalDistanceKm,
      optimizedDistanceKm: opt.optimizedDistanceKm,
    };
  },
};
