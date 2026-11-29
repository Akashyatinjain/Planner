import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AuthzError, requireAuth, requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { recalculateTripCosts } from "@/lib/itinerary-helpers";
import { generateTripItinerary } from "@/lib/ai/itinerary-pipeline";
import { optimizeDayActivities } from "@/lib/routing";
import { recordAuditLog } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";

const applySchema = z.object({
  messageId: z.string().min(1),
  decision: z.enum(["CONFIRM", "DISMISS"]),
});

const id = z.string().min(1);
const cost = z.coerce.number().finite().min(0).max(9_999_999_999.99);
const actionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("UPDATE_ACTIVITY"),
    payload: z.object({
      activityId: id,
      updates: z.object({
        title: z.string().trim().min(2).max(160).optional(),
        estimatedCost: cost.optional(),
        notes: z.string().max(2000).nullable().optional(),
      }).refine((updates) => Object.keys(updates).length > 0, "No activity changes were proposed."),
    }),
  }),
  z.object({ type: z.literal("REMOVE_ACTIVITY"), payload: z.object({ activityId: id }) }),
  z.object({
    type: z.literal("ADD_ACTIVITY"),
    payload: z.object({
      dayId: id,
      title: z.string().trim().min(2).max(160).default("Suggested Activity"),
      locationName: z.string().trim().min(2).max(250).default("Destination"),
      latitude: z.number().finite().min(-90).max(90).nullish(),
      longitude: z.number().finite().min(-180).max(180).nullish(),
      estimatedCost: cost.default(0),
      activityType: z.string().max(60).default("SIGHTSEEING"),
    }),
  }),
  z.object({
    type: z.literal("REGENERATE_DAY"),
    payload: z.object({ dayNumber: z.coerce.number().int().positive() }),
  }),
  z.object({ type: z.literal("OPTIMIZE_ROUTE"), payload: z.object({ dayId: id }) }),
  z.object({ type: z.literal("UPDATE_BUDGET"), payload: z.object({ totalBudget: cost.min(0.01) }) }),
]);

async function updateProposal(db, messageId, userId, actionStatus) {
  const result = await db.chatMessage.updateMany({
    where: { id: messageId, userId, actionStatus: "PENDING" },
    data: { actionStatus },
  });
  if (!result.count) throw new AuthzError("This proposal is no longer pending.", 409);
}

async function applyTripChange(tx, trip, action, route) {
  const { id: tripId } = trip;
  const { type, payload } = action;
  switch (type) {
    case "UPDATE_ACTIVITY":
      await tx.activity.update({
        where: { id: payload.activityId, tripId },
        data: { ...payload.updates, version: { increment: 1 } },
      });
      break;
    case "REMOVE_ACTIVITY":
      await tx.activity.delete({ where: { id: payload.activityId, tripId, isLocked: false } });
      break;
    case "ADD_ACTIVITY": {
      const { dayId, ...activity } = payload;
      const day = await tx.itineraryDay.findUniqueOrThrow({
        where: { id: dayId, tripId },
        select: { activities: { select: { sortOrder: true }, orderBy: { sortOrder: "desc" }, take: 1 } },
      });
      await tx.activity.create({
        data: {
          ...activity,
          dayId,
          tripId,
          currency: trip.currency,
          sortOrder: (day.activities[0]?.sortOrder ?? -1) + 1,
          timeSlot: "AFTERNOON",
        },
      });
      break;
    }
    case "OPTIMIZE_ROUTE":
      for (const [index, activity] of route.orderedActivities.entries()) {
        await tx.activity.update({
          where: { id: activity.id, dayId: payload.dayId, tripId, version: activity.version },
          data: {
            sortOrder: index,
            distanceFromPrevKm: activity.distanceFromPrevKm ?? null,
            travelTimeFromPrevMin: activity.travelTimeFromPrevMin ?? null,
            version: { increment: 1 },
          },
        });
      }
      await tx.itineraryDay.update({
        where: { id: payload.dayId, tripId },
        data: {
          routeDistanceKm: route.optimizedDistanceKm,
          routeDurationMin: route.optimizedDurationMin,
          estimatedTravelTimeMin: route.optimizedDurationMin,
          routePolyline: route.polyline || Prisma.DbNull,
          isOptimized: true,
        },
      });
      return;
    case "UPDATE_BUDGET":
      await tx.trip.update({ where: { id: tripId }, data: { totalBudget: payload.totalBudget } });
      return;
  }

  await recalculateTripCosts(tripId, tx);
}

export async function POST(request) {
  try {
    const user = await requireAuth();
    const { messageId, decision } = applySchema.parse(await readJson(request));
    const msg = await prisma.chatMessage.findFirst({ where: { id: messageId, userId: user.id } });

    if (!msg?.proposedAction) return apiError("Proposed action not found.", 404);
    if (msg.actionStatus !== "PENDING") return apiError("This proposal is no longer pending.", 409);

    if (decision === "DISMISS") {
      await updateProposal(prisma, msg.id, user.id, "DISMISSED");
      return apiSuccess({ status: "DISMISSED" });
    }

    const tripId = msg.tripId;
    if (!tripId) return apiError("Missing trip context for proposal.", 400);

    const { trip } = await requireTripAccess(tripId, "EDITOR");
    const action = actionSchema.parse(msg.proposedAction);
    if (action.type === "REGENERATE_DAY") {
      await generateTripItinerary({
        tripId,
        userId: user.id,
        targetDayNumber: action.payload.dayNumber,
        proposalId: msg.id,
      });
    } else {
      let route;
      if (action.type === "OPTIMIZE_ROUTE") {
        const day = await prisma.itineraryDay.findUniqueOrThrow({
          where: { id: action.payload.dayId, tripId },
          include: { activities: { orderBy: { sortOrder: "asc" } } },
        });
        route = await optimizeDayActivities(day.activities, { mode: "DRIVING" });
      }

      await prisma.$transaction(async (tx) => {
        await tx.trip.update({
          where: { id: tripId, version: trip.version },
          data: { version: { increment: 1 } },
        });
        await updateProposal(tx, msg.id, user.id, "APPLIED");
        await applyTripChange(tx, trip, action, route);
      });
    }

    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "AI_PROPOSAL_APPLIED",
      entityType: "Trip",
      entityId: tripId,
      details: { type: action.type, summary: msg.proposedAction.summary ?? null },
    });
    await publishTripEvent(tripId, action.type === "UPDATE_BUDGET" ? "expenses.updated" : "itinerary.updated", {
      actorId: user.id,
    });

    return apiSuccess({ status: "APPLIED", tripId });
  } catch (error) {
    return handleApiError(error);
  }
}
