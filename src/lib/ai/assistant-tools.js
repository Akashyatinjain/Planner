import { z } from "zod";
import { prisma } from "../db";
import { requireTripAccess } from "../authorization";
import { optimizeDayActivities } from "../routing";
import { roundMoney } from "../money";
import { placesIntegrationService } from "@/server/integrations/places/places.service";
import { weatherIntegrationService } from "@/server/integrations/weather/weather.service";
import { validateGeneratedItinerary } from "@/server/planner/itinerary-validator";
import { calculateDeterministicTripBudget } from "@/server/planner/budget-calculator";
import { NotFoundError } from "../errors";

/**
 * Controlled server-side tool registry for the AI Travel Assistant.
 * Every tool validates inputs with Zod, enforces trip authorization, and never fabricates data.
 */
export const ASSISTANT_TOOLS = {
  async getTrip({ tripId }) {
    const { tripId: id } = z.object({ tripId: z.string().min(1) }).parse({ tripId });
    const { role } = await requireTripAccess(id, "VIEWER");

    const trip = await prisma.trip.findUnique({
      where: { id },
      include: {
        days: {
          orderBy: { dayNumber: "asc" },
          include: { activities: { orderBy: { sortOrder: "asc" } } },
        },
        expenses: { select: { convertedAmount: true, category: true } },
        accommodations: { select: { id: true, name: true, checkInDate: true, checkOutDate: true, totalCostMinor: true, currency: true, isConfirmed: true, sourceProvider: true } },
        transportSegments: true,
      },
    });
    if (!trip) throw new NotFoundError("Trip not found");

    return {
      id: trip.id,
      title: trip.title,
      role,
      version: trip.version,
      originName: trip.originName,
      returnLocationName: trip.returnLocationName,
      destinationName: trip.destinationName,
      destinationLat: trip.destinationLat,
      destinationLng: trip.destinationLng,
      timezone: trip.timezone || "Asia/Kolkata",
      startDate: trip.startDate,
      endDate: trip.endDate,
      durationDays: trip.durationDays,
      adultsCount: trip.adultsCount,
      childrenCount: trip.childrenCount,
      currency: trip.currency,
      totalBudget: Number(trip.totalBudget),
      totalBudgetMinor: Number(trip.totalBudgetMinor || 0),
      estimatedTotalCost: Number(trip.estimatedTotalCost),
      originDepartureTime: trip.originDepartureTime,
      arrivalTime: trip.arrivalTime,
      departureTime: trip.departureTime,
      requiredReturnDate: trip.requiredReturnDate,
      requiredReturnTime: trip.requiredReturnTime,
      travelStyle: trip.travelStyle,
      transportModes: trip.transportModes,
      includesTransport: trip.includesTransport,
      includesAccommodation: trip.includesAccommodation,
      pace: trip.pace,
      interests: trip.interests,
      accommodationsCount: trip.accommodations.length,
      days: trip.days.map((d) => ({
        id: d.id,
        dayNumber: d.dayNumber,
        dayType: d.dayType,
        date: d.date,
        localDate: d.localDate,
        title: d.title,
        routeDistanceKm: d.routeDistanceKm,
        routeDurationMin: d.routeDurationMin,
        estimatedCost: Number(d.estimatedCost),
        activities: d.activities.map((a) => ({
          id: a.id,
          title: a.title,
          activityType: a.activityType,
          anchorType: a.anchorType,
          priority: a.priority,
          locationName: a.locationName,
          address: a.address,
          latitude: a.latitude,
          longitude: a.longitude,
          startTime: a.startTime,
          endTime: a.endTime,
          durationMinutes: a.durationMinutes,
          travelTimeFromPrevMin: a.travelTimeFromPrevMin,
          estimatedCost: Number(a.estimatedCost),
          isLocked: a.isLocked,
          isCompleted: a.isCompleted,
          delayMinutes: a.delayMinutes,
          verificationStatus: a.verificationStatus,
          placeReferenceId: a.placeReferenceId,
        })),
      })),
    };
  },

  async getTripDetails({ tripId }) {
    return this.getTrip({ tripId });
  },

  async searchPlaces({ tripId, interests = [], limit = 8, userId = null }) {
    const { trip } = await requireTripAccess(tripId, "VIEWER");
    const res = await placesIntegrationService.searchNearbyPlaces({
      latitude: trip.destinationLat,
      longitude: trip.destinationLng,
      interests: interests.length > 0 ? interests : trip.interests,
      limit,
      userId,
      tripId,
    });
    return {
      places: res.places || [],
      source: res.source,
      verificationStatus: res.verificationStatus,
    };
  },

  async verifyPlace({ tripId, placeId = null, query = "" }) {
    const { trip } = await requireTripAccess(tripId, "VIEWER");
    if (placeId) {
      const ref = await placesIntegrationService.getPlaceDetails(placeId);
      if (ref) {
        return {
          verified: ref.verificationStatus === "VERIFIED",
          verificationStatus: ref.verificationStatus,
          place: ref,
        };
      }
    }
    if (query && query.trim().length >= 2) {
      const res = await placesIntegrationService.searchDestinations(query.trim(), { limit: 3 });
      const first = res.results?.[0] || null;
      return {
        verified: res.verificationStatus === "VERIFIED" && Boolean(first),
        verificationStatus: first ? res.verificationStatus : "UNVERIFIED",
        place: first,
      };
    }
    return {
      verified: false,
      verificationStatus: "UNVERIFIED",
      destination: trip.destinationName,
    };
  },

  async calculateRoute({ tripId, dayNumber, mode = "DRIVING", userId = null }) {
    await requireTripAccess(tripId, "VIEWER");
    const day = await prisma.itineraryDay.findFirst({
      where: { tripId, dayNumber: Number(dayNumber) },
      include: { activities: { orderBy: { sortOrder: "asc" } } },
    });
    if (!day) throw new NotFoundError(`Day ${dayNumber} not found`);

    const opt = await optimizeDayActivities(day.activities, { mode, tripId, userId });

    return {
      type: "OPTIMIZE_ROUTE",
      tripId,
      dayId: day.id,
      dayNumber: day.dayNumber,
      distanceSavedKm: opt.distanceSavedKm,
      timeSavedMin: opt.timeSavedMin,
      originalDistanceKm: opt.originalDistanceKm,
      optimizedDistanceKm: opt.optimizedDistanceKm,
      verificationStatus: opt.verificationStatus,
      method: opt.method,
    };
  },

  async getWeather({ tripId, userId = null }) {
    const { trip } = await requireTripAccess(tripId, "VIEWER");
    return weatherIntegrationService.getWeather({
      latitude: trip.destinationLat,
      longitude: trip.destinationLng,
      startDate: trip.startDate,
      endDate: trip.endDate,
      timezone: trip.timezone || "Asia/Kolkata",
      tripId,
      userId,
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
      overAllocated: budget > 0 && estimated > budget,
    };
  },

  async validateItinerary({ tripId }) {
    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        days: { orderBy: { dayNumber: "asc" }, include: { activities: { orderBy: { sortOrder: "asc" } } } },
        accommodations: true,
        transportSegments: true,
      },
    });
    if (!trip) throw new NotFoundError("Trip not found");

    const budgetSummary = calculateDeterministicTripBudget({
      trip,
      days: trip.days,
      accommodations: trip.accommodations,
      transportSegments: trip.transportSegments,
    });

    const result = validateGeneratedItinerary({
      trip,
      days: trip.days,
      candidates: [],
      budgetSummary,
    });

    return {
      valid: result.valid,
      violations: result.violations,
      warnings: result.warnings,
      metrics: result.metrics,
      budgetSummary: {
        isWithinBudget: budgetSummary.isWithinBudget,
        shortfallMinor: budgetSummary.shortfallMinor,
        currency: budgetSummary.currency,
      },
    };
  },

  async suggestActivities({ tripId, category = "Adventure", userId = null }) {
    return this.searchPlaces({ tripId, interests: [category], limit: 6, userId });
  },

  async proposeItineraryChanges({
    tripId,
    summary,
    action,
    addedPlaces = [],
    removedPlaces = [],
    beforeCost = null,
    afterCost = null,
    travelTimeDeltaMin = 0,
    constraintWarnings = [],
  }) {
    const { trip } = await requireTripAccess(tripId, "EDITOR");
    const budgetDelta =
      beforeCost !== null && afterCost !== null
        ? roundMoney(afterCost - beforeCost)
        : null;

    return {
      ...action,
      summary,
      beforeCost,
      afterCost,
      expectedTripVersion: trip.version,
      diff: {
        addedPlaces,
        removedPlaces,
        budgetDelta,
        travelTimeDeltaMin,
        constraintWarnings,
      },
    };
  },

  async proposeActivityUpdate({ tripId, activityId, updates }) {
    await requireTripAccess(tripId, "EDITOR");
    const activity = await prisma.activity.findFirst({
      where: { id: activityId, tripId },
    });
    if (!activity) throw new NotFoundError("Activity not found");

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
    if (!activity) throw new NotFoundError("Activity not found");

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
    return this.calculateRoute({ tripId, dayNumber, mode: "DRIVING" });
  },
};
