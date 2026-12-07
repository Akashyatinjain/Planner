import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { AuthorizationError, BadRequestError, ConflictError, NotFoundError } from "@/lib/errors";
import { ASSISTANT_TOOLS } from "@/lib/ai/assistant-tools";
import { generateStructuredJson } from "@/lib/ai/provider";
import { formatMoney, roundMoney } from "@/lib/money";
import { recalculateTripCosts } from "@/lib/itinerary-helpers";
import { optimizeDayActivities } from "@/lib/routing";
import { recordAuditLog } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";
import { majorToMinor } from "@/server/repositories/base";
import { assistantRepository } from "@/server/repositories/assistant.repository";
import { runItineraryGeneration } from "@/server/planner/orchestrator";
import { itineraryService } from "@/server/services/itinerary.service";
import { getRegionalTravelAdvisories } from "@/server/integrations/transport/transport.service";
import { formatMinutesToTime, parseTimeToMinutes } from "@/server/planner/time-scheduler";

const chatInputSchema = z.object({
  tripId: z.string().nullable().optional(),
  conversationId: z.string().nullable().optional(),
  message: z.string().trim().min(1).max(2500),
});

const applyDecisionSchema = z.object({
  decision: z.enum(["CONFIRM", "DISMISS"]),
});

const actionIdSchema = z.string().min(1);
const costSchema = z.coerce.number().finite().min(0).max(9_999_999_999.99);

const proposalActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("UPDATE_ACTIVITY"),
    payload: z.object({
      activityId: actionIdSchema,
      updates: z
        .object({
          title: z.string().trim().min(2).max(160).optional(),
          estimatedCost: costSchema.optional(),
          notes: z.string().max(2000).nullable().optional(),
        })
        .refine((updates) => Object.keys(updates).length > 0, "No activity changes specified."),
    }),
  }),
  z.object({ type: z.literal("REMOVE_ACTIVITY"), payload: z.object({ activityId: actionIdSchema }) }),
  z.object({
    type: z.literal("ADD_ACTIVITY"),
    payload: z.object({
      dayId: actionIdSchema,
      title: z.string().trim().min(2).max(160).default("Suggested Activity"),
      locationName: z.string().trim().min(2).max(250).default("Destination"),
      latitude: z.number().finite().min(-90).max(90).nullish(),
      longitude: z.number().finite().min(-180).max(180).nullish(),
      estimatedCost: costSchema.default(0),
      activityType: z.string().max(60).default("SIGHTSEEING"),
      startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      durationMinutes: z.coerce.number().int().min(10).max(720).optional(),
      verificationStatus: z
        .enum(["VERIFIED", "ESTIMATED", "UNVERIFIED", "STALE", "UNAVAILABLE"])
        .optional(),
    }),
  }),
  z.object({
    type: z.literal("REGENERATE_DAY"),
    payload: z.object({
      dayNumber: z.coerce.number().int().positive(),
      reason: z.string().max(300).optional(),
    }),
  }),
  z.object({ type: z.literal("OPTIMIZE_ROUTE"), payload: z.object({ dayId: actionIdSchema }) }),
  z.object({
    type: z.literal("UPDATE_BUDGET"),
    payload: z.object({ totalBudget: costSchema.min(0.01) }),
  }),
  z.object({
    type: z.literal("REPORT_DELAY"),
    payload: z.object({
      dayId: actionIdSchema,
      dayNumber: z.coerce.number().int().positive().optional(),
      delayMinutes: z.coerce.number().int().min(-120).max(360),
      fromActivityId: actionIdSchema.optional(),
      reason: z.string().max(240).optional(),
    }),
  }),
  z.object({
    type: z.literal("SWAP_DAYS"),
    payload: z.object({
      dayNumberA: z.coerce.number().int().positive(),
      dayNumberB: z.coerce.number().int().positive(),
    }),
  }),
  z.object({
    type: z.literal("CHANGE_TRANSPORT_MODE"),
    payload: z.object({
      transportMode: z.enum([
        "FLIGHT",
        "TRAIN",
        "BUS",
        "CAR",
        "MOTORCYCLE",
        "RENTAL_SCOOTER",
        "METRO",
        "AUTO",
        "TAXI",
        "FERRY",
        "SHARED_TRANSPORT",
        "PUBLIC_TRANSPORT",
      ]),
    }),
  }),
  z.object({
    type: z.literal("UPDATE_TIMING_CONSTRAINTS"),
    payload: z.object({
      originDepartureTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
      arrivalTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
      departureTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
      requiredReturnTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
      returnLocationName: z.string().trim().min(2).max(200).optional(),
      travelStyle: z.enum(["BUDGET", "STANDARD", "LUXURY"]).optional(),
      extendDays: z.coerce.number().int().min(1).max(7).optional(),
    }),
  }),
]);

const assistantAiSchema = z.object({
  replyMarkdown: z.string(),
  requestedTools: z
    .array(
      z.object({
        name: z.enum(["getWeather", "searchPlaces", "verifyPlace", "calculateRoute", "validateItinerary"]),
        args: z.record(z.any()).optional(),
      })
    )
    .max(3)
    .optional(),
  proposedAction: z
    .object({
      type: z.enum([
        "UPDATE_ACTIVITY",
        "REMOVE_ACTIVITY",
        "ADD_ACTIVITY",
        "REGENERATE_DAY",
        "OPTIMIZE_ROUTE",
        "UPDATE_BUDGET",
        "REPORT_DELAY",
        "SWAP_DAYS",
        "CHANGE_TRANSPORT_MODE",
        "UPDATE_TIMING_CONSTRAINTS",
      ]),
      summary: z.string(),
      payload: z.record(z.any()),
      beforeCost: z.number().optional(),
      afterCost: z.number().optional(),
      diff: z
        .object({
          addedPlaces: z.array(z.string()).default([]),
          removedPlaces: z.array(z.string()).default([]),
          budgetDelta: z.number().nullable().optional(),
          travelTimeDeltaMin: z.number().optional(),
          constraintWarnings: z.array(z.string()).default([]),
        })
        .optional(),
    })
    .nullable()
    .optional(),
});

function serializeMessageDto(msg) {
  return {
    id: msg.id,
    conversationId: msg.conversationId,
    role: msg.role,
    content: msg.content,
    toolCalls: Array.isArray(msg.toolCalls) ? msg.toolCalls : [],
    proposalJson: msg.proposalJson || null,
    proposedAction: msg.proposalJson || msg.proposedAction || null,
    proposalStatus: msg.proposalStatus || msg.actionStatus || null,
    actionStatus: msg.proposalStatus || msg.actionStatus || null,
    expectedTripVersion: msg.expectedTripVersion ?? null,
    appliedAt: msg.appliedAt || null,
    createdAt: msg.createdAt,
  };
}

async function buildRuleBasedReply({ trip, budget, validation, message, canEdit, userId }) {
  const lower = message.toLowerCase();
  const toolLogs = [];

  if (!trip) {
    return {
      replyMarkdown:
        "Select a trip from the dropdown above so I can inspect its verified itinerary, route distances, minor-unit budget, places, and weather before proposing edits.",
      toolCalls: toolLogs,
      proposedAction: null,
    };
  }

  // Regional / India / safety advisory intent
  if (
    lower.includes("permit") ||
    lower.includes("advisory") ||
    lower.includes("monsoon") ||
    lower.includes("india") ||
    lower.includes("safety")
  ) {
    const adv = getRegionalTravelAdvisories({
      destination: trip.destinationName,
      startDate: new Date().toISOString(),
    });
    const list = adv.length
      ? adv.map((a) => `- **${a.type.replace(/_/g, " ")}** (${a.severity}): ${a.message}`).join("\n")
      : "- No special regional permit or seasonal advisory flags detected for this corridor.";
    return {
      replyMarkdown: `Regional travel advisories for **${trip.destinationName}**:\n\n${list}`,
      toolCalls: ["getRegionalTravelAdvisories"],
      proposedAction: null,
    };
  }

  // Delay / running late / schedule shift intent
  const delayMatch =
    lower.match(/(\d+(?:\.\d+)?)\s*(?:hr|hrs|hour|hours|h)\s*(?:late|delay|delayed|behind|later)/) ||
    lower.match(/(?:delay|delayed|late|shift)\s*(?:by|for|ahead)?\s*(\d+(?:\.\d+)?)\s*(?:hr|hrs|hour|hours|h)\b/);
  const minDelayMatch =
    lower.match(/(\d+)\s*(?:m|min|mins|minutes?)\s*(?:late|delay|delayed|behind|later)/) ||
    lower.match(/(?:delay|delayed|late|shift)\s*(?:by|for|ahead)?\s*(\d+)\s*(?:m|min|mins|minutes?)\b/);
  if (delayMatch || minDelayMatch || lower.includes("running late") || lower.includes("flight delayed")) {
    const delayMinutes = delayMatch
      ? Math.round(Number(delayMatch[1]) * 60)
      : minDelayMatch
        ? Number(minDelayMatch[1])
        : 60;
    const dayNumMatch = lower.match(/\bday\s*(\d+)\b/);
    const targetDayNum = dayNumMatch ? Number(dayNumMatch[1]) : 1;
    const targetDay = trip.days.find((d) => d.dayNumber === targetDayNum) || trip.days[0];
    if (targetDay) {
      const proposal = canEdit
        ? await ASSISTANT_TOOLS.proposeItineraryChanges({
            tripId: trip.id,
            summary: `Shift Day ${targetDay.dayNumber} upcoming stops by +${delayMinutes} min due to delay`,
            action: {
              type: "REPORT_DELAY",
              payload: {
                dayId: targetDay.id,
                dayNumber: targetDay.dayNumber,
                delayMinutes: Math.min(360, Math.max(15, delayMinutes)),
                reason: message.slice(0, 120),
              },
            },
            travelTimeDeltaMin: delayMinutes,
            constraintWarnings:
              trip.requiredReturnTime && targetDay.dayNumber === trip.days.length
                ? [`Verify return departure remains clear of your ${trip.requiredReturnTime} return deadline.`]
                : [],
          })
        : null;
      return {
        replyMarkdown: `Understood — shifting upcoming unlocked activities on **Day ${targetDay.dayNumber}** forward by **${delayMinutes} minutes** preserves your completed/locked bookings cleanly.`,
        toolCalls: toolLogs,
        proposedAction: proposal,
      };
    }
  }

  // Swap two days intent (e.g., "swap Day 2 and Day 3")
  const swapMatch = lower.match(/\b(?:swap|switch|exchange)\s+day\s*(\d+)\s*(?:and|with|&|to)\s*day\s*(\d+)/i);
  if (swapMatch) {
    const dayA = Number(swapMatch[1]);
    const dayB = Number(swapMatch[2]);
    const existsA = trip.days.find((d) => d.dayNumber === dayA);
    const existsB = trip.days.find((d) => d.dayNumber === dayB);
    if (existsA && existsB && dayA !== dayB) {
      const proposal = canEdit
        ? await ASSISTANT_TOOLS.proposeItineraryChanges({
            tripId: trip.id,
            summary: `Swap Day ${dayA} and Day ${dayB} schedules cleanly`,
            action: {
              type: "SWAP_DAYS",
              payload: { dayNumberA: dayA, dayNumberB: dayB },
            },
          })
        : null;
      return {
        replyMarkdown: `I can swap **Day ${dayA}** (${existsA.title || "activities"}) and **Day ${dayB}** (${existsB.title || "activities"}) while keeping calendar dates aligned.`,
        toolCalls: toolLogs,
        proposedAction: proposal,
      };
    }
  }

  // Switch transport mode intent (e.g., "use trains instead of flights", "switch to bus")
  const modeSwitchMatch = lower.match(
    /\b(?:use|switch\s+to|change\s+to|prefer)\s+(trains?|flights?|bus(?:es)?|metro|car|auto)\b/i
  );
  if (modeSwitchMatch) {
    const raw = modeSwitchMatch[1].toLowerCase();
    const mapped = raw.startsWith("train")
      ? "TRAIN"
      : raw.startsWith("flight")
        ? "FLIGHT"
        : raw.startsWith("bus")
          ? "BUS"
          : raw.startsWith("metro")
            ? "METRO"
            : raw.startsWith("auto")
              ? "AUTO"
              : "CAR";
    const proposal = canEdit
      ? await ASSISTANT_TOOLS.proposeItineraryChanges({
          tripId: trip.id,
          summary: `Switch primary transport to ${mapped} and recalculate door-to-door schedule & fares`,
          action: {
            type: "CHANGE_TRANSPORT_MODE",
            payload: { transportMode: mapped },
          },
          constraintWarnings: [
            "Re-running schedule adjusts transit durations, station/airport buffers, and fare estimates.",
          ],
        })
      : null;
    return {
      replyMarkdown: `I can switch your primary mode to **${mapped}** and regenerate your door-to-door timeline, check-in buffers, and budget breakdown.`,
      toolCalls: toolLogs,
      proposedAction: proposal,
    };
  }

  // Return deadline / arrival time / cheaper stay / extend days intent
  const deadlineMatch = message.match(
    /\b(?:reach|be back|return)(?:\s+(?:to|at)?\s*([a-zA-Z0-9\s,.-]{2,40}?))?\s+(?:before|by)\s+(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i
  );
  if (
    deadlineMatch ||
    lower.includes("cheaper hotel") ||
    lower.includes("cheaper stay") ||
    lower.includes("budget hotel") ||
    lower.includes("extend trip")
  ) {
    const updates = {};
    const descParts = [];
    if (deadlineMatch) {
      let hr = Number(deadlineMatch[2]);
      const min = Number(deadlineMatch[3] || 0);
      const ap = (deadlineMatch[4] || "").toLowerCase();
      if (ap === "pm" && hr < 12) hr += 12;
      if (ap === "am" && hr === 12) hr = 0;
      const clock = `${String(hr).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
      updates.requiredReturnTime = clock;
      if (deadlineMatch[1]?.trim()) {
        updates.returnLocationName = deadlineMatch[1].trim();
      }
      descParts.push(`return deadline ${clock}${updates.returnLocationName ? ` at ${updates.returnLocationName}` : ""}`);
    }
    if (lower.includes("cheaper hotel") || lower.includes("cheaper stay") || lower.includes("budget hotel")) {
      updates.travelStyle = "BUDGET";
      descParts.push("budget-tier accommodation");
    }
    if (lower.includes("extend trip")) {
      const extMatch = lower.match(/(\d+)\s*day/);
      updates.extendDays = extMatch ? Math.min(7, Number(extMatch[1])) : 1;
      descParts.push(`extend trip by ${updates.extendDays} day(s)`);
    }
    const proposal =
      canEdit && Object.keys(updates).length > 0
        ? await ASSISTANT_TOOLS.proposeItineraryChanges({
            tripId: trip.id,
            summary: `Update trip (${descParts.join(", ")}) and re-solve itinerary backwards`,
            action: { type: "UPDATE_TIMING_CONSTRAINTS", payload: updates },
          })
        : null;
    if (proposal) {
      return {
        replyMarkdown: `I can update your plan (${descParts.join(", ")}) and recalculate all daily slots backwards cleanly.`,
        toolCalls: toolLogs,
        proposedAction: proposal,
      };
    }
  }

  // Insert meal / rest break intent
  if (/\b(?:add|insert|include)\b.*\b(?:lunch|dinner|breakfast|snack|tea|break)\b/i.test(lower)) {
    const dayNumMatch = lower.match(/\bday\s*(\d+)\b/);
    const dayObj = trip.days.find((d) => d.dayNumber === Number(dayNumMatch?.[1] || 1)) || trip.days[0];
    if (dayObj && canEdit) {
      const isDinner = lower.includes("dinner");
      const isBreakfast = lower.includes("breakfast");
      const isTea = lower.includes("tea") || lower.includes("snack") || lower.includes("break");
      const start = isBreakfast ? "08:30" : isDinner ? "19:30" : isTea ? "16:30" : "13:00";
      const end = isBreakfast ? "09:15" : isDinner ? "20:30" : isTea ? "17:00" : "13:45";
      const title = isBreakfast ? "Breakfast Break" : isDinner ? "Dinner Break" : isTea ? "Tea & Refreshment Break" : "Lunch Break";
      const proposal = await ASSISTANT_TOOLS.proposeItineraryChanges({
        tripId: trip.id,
        summary: `Add "${title}" (${start}–${end}) on Day ${dayObj.dayNumber}`,
        action: {
          type: "ADD_ACTIVITY",
          payload: {
            dayId: dayObj.id,
            title,
            locationName: trip.destinationName,
            activityType: isTea && lower.includes("break") && !lower.includes("tea") ? "RELAXATION" : "FOOD",
            startTime: start,
            endTime: end,
            durationMinutes: 45,
            estimatedCost: isTea ? 150 : 450,
            verificationStatus: "ESTIMATED",
          },
        },
        addedPlaces: [title],
        beforeCost: budget.estimatedActivitiesCost,
        afterCost: roundMoney(budget.estimatedActivitiesCost + (isTea ? 150 : 450)),
      });
      return {
        replyMarkdown: `I can add **${title}** (${start}–${end}) on **Day ${dayObj.dayNumber}**.`,
        toolCalls: toolLogs,
        proposedAction: proposal,
      };
    }
  }

  // Validation / conflict check intent
  if (lower.includes("validate") || lower.includes("check") || lower.includes("conflict") || lower.includes("issue")) {
    toolLogs.push("validateItinerary");
    const issueLines = [
      ...validation.violations.map((v) => `- **Conflict**: ${v.message}`),
      ...validation.warnings.map((w) => `- **Advisory**: ${typeof w === "string" ? w : w.message}`),
    ];
    return {
      replyMarkdown:
        issueLines.length > 0
          ? `Itinerary constraint audit for **${trip.title}**:\n\n${issueLines.join("\n")}`
          : `All **${trip.days.length} days** in **${trip.title}** passed timing, grounding, and budget validation checks cleanly.`,
      toolCalls: toolLogs,
      proposedAction: null,
    };
  }

  // Weather intent
  if (lower.includes("weather") || lower.includes("rain") || lower.includes("outdoor")) {
    const weather = await ASSISTANT_TOOLS.getWeather({ tripId: trip.id, userId });
    toolLogs.push("getWeather");
    if (!weather.available) {
      const proposal = canEdit
        ? await ASSISTANT_TOOLS.proposeItineraryChanges({
            tripId: trip.id,
            summary: "Regenerate Day 1 prioritizing indoor/rain-safe venues",
            action: {
              type: "REGENERATE_DAY",
              payload: { dayNumber: 1, reason: "Weather-safe backup" },
            },
            beforeCost: budget.estimatedActivitiesCost,
            afterCost: budget.estimatedActivitiesCost,
            constraintWarnings: [weather.reason],
          })
        : null;

      return {
        replyMarkdown: `Weather forecast is currently ${weather.verificationStatus} (${weather.reason}). If rain is likely in **${trip.destinationName}**, I can regenerate Day 1 with indoor museums and sheltered venues.${!canEdit ? " *(Editor role required to apply changes.)*" : ""}`,
        toolCalls: toolLogs,
        proposedAction: proposal,
      };
    }

    const summaryLines = (weather.daily || [])
      .slice(0, 4)
      .map(
        (d) =>
          `- **${d.date}**: ${d.tempMinC}°–${d.tempMaxC}°C, ${d.condition} (Rain chance: ${d.rainProbability}%)`
      )
      .join("\n");
    return {
      replyMarkdown: `Live weather forecast for **${trip.destinationName}** (${weather.verificationStatus}):\n\n${summaryLines}`,
      toolCalls: toolLogs,
      proposedAction: null,
    };
  }

  // Route optimization intent
  if (lower.includes("route") || lower.includes("optimize") || lower.includes("distance")) {
    const targetDay = lower.includes("day 2") || lower.includes("tomorrow") ? 2 : 1;
    const dayObj = trip.days.find((d) => d.dayNumber === targetDay) || trip.days[0];
    if (dayObj) {
      const opt = await ASSISTANT_TOOLS.calculateRoute({
        tripId: trip.id,
        dayNumber: dayObj.dayNumber,
        userId,
      });
      toolLogs.push("calculateRoute");
      const proposal = canEdit
        ? await ASSISTANT_TOOLS.proposeItineraryChanges({
            tripId: trip.id,
            summary: `Apply optimized route order to Day ${dayObj.dayNumber} (save ${opt.distanceSavedKm} km)`,
            action: {
              type: "OPTIMIZE_ROUTE",
              payload: { dayId: dayObj.id, dayNumber: dayObj.dayNumber },
            },
            travelTimeDeltaMin: -(opt.timeSavedMin || 0),
            constraintWarnings:
              opt.verificationStatus !== "VERIFIED"
                ? ["Estimated road travel time until a live routing key is connected."]
                : [],
          })
        : null;

      return {
        replyMarkdown: `Route analysis for **Day ${dayObj.dayNumber}** (${opt.verificationStatus}):\n\n- Original distance: **${opt.originalDistanceKm} km**\n- Optimized distance: **${opt.optimizedDistanceKm} km**\n- Potential savings: **${opt.distanceSavedKm} km** (${opt.timeSavedMin} mins)`,
        toolCalls: toolLogs,
        proposedAction: proposal,
      };
    }
  }

  // Places / dining / temples / adventure
  if (
    lower.includes("restaurant") ||
    lower.includes("food") ||
    lower.includes("adventure") ||
    lower.includes("religious") ||
    lower.includes("temple")
  ) {
    const category = lower.includes("adventure")
      ? "Adventure"
      : lower.includes("religious") || lower.includes("temple")
        ? "Religious places"
        : "Local food";
    const placesRes = await ASSISTANT_TOOLS.searchPlaces({
      tripId: trip.id,
      interests: [category],
      limit: 6,
      userId,
    });
    toolLogs.push("searchPlaces");

    const day1 = trip.days[0];
    const firstPlace = placesRes.places?.[0] || null;
    const placesList = (placesRes.places || [])
      .slice(0, 4)
      .map((p) => `- **${p.name}** — ${p.address || trip.destinationName} (${p.verificationStatus || placesRes.verificationStatus})`)
      .join("\n");

    const proposal =
      canEdit && day1 && firstPlace
        ? await ASSISTANT_TOOLS.proposeItineraryChanges({
            tripId: trip.id,
            summary: `Add "${firstPlace.name}" to Day ${day1.dayNumber}`,
            action: {
              type: "ADD_ACTIVITY",
              payload: {
                dayId: day1.id,
                title: firstPlace.name,
                locationName: firstPlace.address || trip.destinationName,
                latitude: firstPlace.latitude ?? null,
                longitude: firstPlace.longitude ?? null,
                estimatedCost: 500,
                activityType: category.toUpperCase().replace(/\s+/g, "_"),
                verificationStatus: firstPlace.verificationStatus || placesRes.verificationStatus,
              },
            },
            addedPlaces: [firstPlace.name],
            beforeCost: budget.estimatedActivitiesCost,
            afterCost: roundMoney(budget.estimatedActivitiesCost + 500),
          })
        : null;

    return {
      replyMarkdown:
        placesRes.places.length > 0
          ? `Verified **${category}** places near **${trip.destinationName}** (${placesRes.verificationStatus}):\n\n${placesList}`
          : `No live verified **${category}** places are available right now (${placesRes.verificationStatus}). Configure \`GEOAPIFY_API_KEY\` or \`GOOGLE_MAPS_SERVER_API_KEY\` to ground real venues before modifying your itinerary.`,
      toolCalls: toolLogs,
      proposedAction: proposal,
    };
  }

  // Budget adjustment
  if (lower.includes("reduce") || lower.includes("cheaper") || lower.includes("budget")) {
    const allActs = trip.days.flatMap((d) => d.activities);
    const priciest = [...allActs]
      .filter((a) => !a.isLocked)
      .sort((a, b) => b.estimatedCost - a.estimatedCost)[0];
    const matchNum = message.match(/(\d[\d,]*)/);
    const reduction = matchNum ? Number(matchNum[1].replace(/,/g, "")) : 2000;
    const newBudget = Math.max(1000, roundMoney(budget.totalBudget - reduction));

    if (priciest && priciest.estimatedCost > 0 && canEdit) {
      const halvedCost = Math.round(priciest.estimatedCost * 0.5);
      const proposal = await ASSISTANT_TOOLS.proposeItineraryChanges({
        tripId: trip.id,
        summary: `Reduce "${priciest.title}" estimated cost to ${formatMoney(halvedCost, trip.currency)}`,
        action: {
          type: "UPDATE_ACTIVITY",
          payload: { activityId: priciest.id, updates: { estimatedCost: halvedCost } },
        },
        beforeCost: budget.estimatedActivitiesCost,
        afterCost: roundMoney(budget.estimatedActivitiesCost - (priciest.estimatedCost - halvedCost)),
      });

      return {
        replyMarkdown: `Current budget: **${formatMoney(budget.totalBudget, trip.currency)}** | Planned activity total: **${formatMoney(budget.estimatedActivitiesCost, trip.currency)}**.\n\nLowering **${priciest.title}** from ${formatMoney(priciest.estimatedCost, trip.currency)} to ${formatMoney(halvedCost, trip.currency)} trims costs safely without touching locked bookings.`,
        toolCalls: toolLogs,
        proposedAction: proposal,
      };
    }

    const proposal = canEdit
      ? await ASSISTANT_TOOLS.proposeItineraryChanges({
          tripId: trip.id,
          summary: `Update trip budget cap to ${formatMoney(newBudget, trip.currency)}`,
          action: { type: "UPDATE_BUDGET", payload: { totalBudget: newBudget } },
          beforeCost: budget.totalBudget,
          afterCost: newBudget,
        })
      : null;

    return {
      replyMarkdown: `Current trip budget is **${formatMoney(budget.totalBudget, trip.currency)}** (actual expenses **${formatMoney(budget.actualExpenses, trip.currency)}**).`,
      toolCalls: toolLogs,
      proposedAction: proposal,
    };
  }

  // Packing
  if (lower.includes("pack")) {
    return {
      replyMarkdown: `Packing checklist suggestions for **${trip.destinationName}** (${trip.pace.toLowerCase()} pace):\n\n- Weather-appropriate layers & supportive walking footwear\n- Universal power adapter, power bank, offline route backups\n- Government ID / digital booking copies and personal essentials`,
      toolCalls: toolLogs,
      proposedAction: null,
    };
  }

  return {
    replyMarkdown: `Connected to **${trip.title}** (${trip.days.length} days, budget **${formatMoney(budget.totalBudget, trip.currency)}**, planned activities **${formatMoney(budget.estimatedActivitiesCost, trip.currency)}**, validation warnings: **${validation.warnings.length}**).\n\nTry asking me to:\n- *"Optimize Day 1 route"*\n- *"Validate my itinerary for conflicts"*\n- *"Check weather or India travel advisories"*\n- *"Find nearby local food places"*\n- *"Reduce my budget by 2000"*`,
    toolCalls: toolLogs,
    proposedAction: null,
  };
}

async function applyTripActionTx(tx, trip, action, route) {
  const tripId = trip.id;
  switch (action.type) {
    case "UPDATE_ACTIVITY":
      await tx.activity.update({
        where: { id: action.payload.activityId, tripId },
        data: { ...action.payload.updates, version: { increment: 1 } },
      });
      await recalculateTripCosts(tripId, tx);
      break;
    case "REMOVE_ACTIVITY": {
      const deleted = await tx.activity.deleteMany({
        where: { id: action.payload.activityId, tripId, isLocked: false },
      });
      if (deleted.count === 0) {
        throw new BadRequestError("Activity could not be removed (it may be locked or already removed).");
      }
      await recalculateTripCosts(tripId, tx);
      break;
    }
    case "ADD_ACTIVITY": {
      const { dayId, verificationStatus, startTime, endTime, durationMinutes, ...activity } = action.payload;
      const day = await tx.itineraryDay.findFirst({
        where: { id: dayId, tripId },
        select: { localDate: true, activities: { select: { sortOrder: true }, orderBy: { sortOrder: "desc" }, take: 1 } },
      });
      if (!day) throw new NotFoundError("Target day not found for this trip.");
      const startMin = parseTimeToMinutes(startTime || "14:00") ?? 14 * 60;
      const durMin = durationMinutes || (endTime && parseTimeToMinutes(endTime) ? Math.max(15, parseTimeToMinutes(endTime) - startMin) : 60);
      const endStr = endTime || formatMinutesToTime(Math.min(23 * 60 + 45, startMin + durMin));
      await tx.activity.create({
        data: {
          ...activity,
          dayId,
          tripId,
          localDate: day.localDate || null,
          startTime: startTime || "14:00",
          endTime: endStr,
          startMinute: startMin,
          endMinute: Math.min(23 * 60 + 50, startMin + durMin),
          durationMinutes: durMin,
          estimatedCostMinor: BigInt(majorToMinor(activity.estimatedCost || 0)),
          currency: trip.currency,
          sortOrder: (day.activities[0]?.sortOrder ?? -1) + 1,
          timeSlot: startMin < 12 * 60 ? "MORNING" : startMin < 17 * 60 ? "AFTERNOON" : "EVENING",
          verificationStatus: verificationStatus || "UNVERIFIED",
        },
      });
      await recalculateTripCosts(tripId, tx);
      break;
    }
    case "OPTIMIZE_ROUTE":
      for (const [index, act] of route.orderedActivities.entries()) {
        await tx.activity.update({
          where: { id: act.id, dayId: action.payload.dayId, tripId, version: act.version },
          data: {
            sortOrder: index,
            startTime: act.startTime,
            endTime: act.endTime,
            startMinute: act.startMinute ?? null,
            endMinute: act.endMinute ?? null,
            timeSlot: act.timeSlot,
            distanceFromPrevKm: act.distanceFromPrevKm ?? null,
            travelTimeFromPrevMin: act.travelTimeFromPrevMin ?? null,
            transportationMode: act.transportationMode || null,
            version: { increment: 1 },
          },
        });
      }
      await tx.itineraryDay.update({
        where: { id: action.payload.dayId, tripId },
        data: {
          routeDistanceKm: route.totalDistanceKm ?? route.optimizedDistanceKm,
          routeDurationMin: route.totalDurationMin ?? route.optimizedDurationMin,
          estimatedTravelTimeMin: route.totalDurationMin ?? route.optimizedDurationMin,
          routePolyline: route.polyline || Prisma.DbNull,
          isOptimized: true,
        },
      });
      break;
    case "REPORT_DELAY":
      await itineraryService.shiftDayScheduleTx(tx, {
        tripId,
        dayId: action.payload.dayId,
        fromActivityId: action.payload.fromActivityId || null,
        delayMinutes: action.payload.delayMinutes,
        trip,
      });
      break;
    case "SWAP_DAYS": {
      const dayA = await tx.itineraryDay.findFirst({
        where: { tripId, dayNumber: action.payload.dayNumberA },
        include: { activities: true },
      });
      const dayB = await tx.itineraryDay.findFirst({
        where: { tripId, dayNumber: action.payload.dayNumberB },
        include: { activities: true },
      });
      if (!dayA || !dayB) throw new NotFoundError("Both days must exist to swap schedules.");
      const aDate = dayA.localDate || dayA.date.toISOString().slice(0, 10);
      const bDate = dayB.localDate || dayB.date.toISOString().slice(0, 10);
      if (dayA.activities.length) {
        await tx.activity.updateMany({
          where: { id: { in: dayA.activities.map((a) => a.id) }, tripId },
          data: { dayId: dayB.id, localDate: bDate },
        });
      }
      if (dayB.activities.length) {
        await tx.activity.updateMany({
          where: { id: { in: dayB.activities.map((a) => a.id) }, tripId },
          data: { dayId: dayA.id, localDate: aDate },
        });
      }
      await tx.itineraryDay.update({
        where: { id: dayA.id },
        data: { title: dayB.title, description: dayB.description },
      });
      await tx.itineraryDay.update({
        where: { id: dayB.id },
        data: { title: dayA.title, description: dayA.description },
      });
      await recalculateTripCosts(tripId, tx);
      break;
    }
    case "UPDATE_BUDGET": {
      const budgetMinor = majorToMinor(action.payload.totalBudget);
      await tx.trip.update({
        where: { id: tripId },
        data: { totalBudget: action.payload.totalBudget, totalBudgetMinor: budgetMinor },
      });
      try {
        await tx.budget.updateMany({
          where: { tripId },
          data: { plannedMinor: budgetMinor },
        });
      } catch {
        // Safe ignore if normalized budget row doesn't exist yet
      }
      break;
    }
  }
}

export const assistantService = {
  async listConversations(userId, tripId = null) {
    return assistantRepository.listConversations(userId, tripId);
  },

  async getConversation(userId, conversationId) {
    const conv = await assistantRepository.getConversationById(conversationId, userId);
    if (!conv) throw new NotFoundError("Conversation not found.");
    return {
      ...conv,
      messages: conv.messages.map(serializeMessageDto),
    };
  },

  async deleteConversation(userId, conversationId) {
    const deleted = await prisma.conversation.deleteMany({ where: { id: conversationId, userId } });
    if (deleted.count === 0) throw new NotFoundError("Conversation not found.");
    return { deleted: true };
  },

  async chat({ user, rawInput }) {
    const input = chatInputSchema.parse(rawInput);
    const tripId = input.tripId || null;

    let trip = null;
    let budget = null;
    let validation = null;
    let canEdit = false;
    const toolCalls = [];

    if (tripId) {
      const access = await requireTripAccess(tripId, "VIEWER");
      canEdit = ["EDITOR", "OWNER"].includes(access.role);
      trip = await ASSISTANT_TOOLS.getTrip({ tripId });
      budget = await ASSISTANT_TOOLS.calculateBudget({ tripId });
      validation = await ASSISTANT_TOOLS.validateItinerary({ tripId });
      toolCalls.push("getTrip", "calculateBudget", "validateItinerary");
    }

    const conversation = await assistantRepository.getOrCreateConversation({
      conversationId: input.conversationId,
      userId: user.id,
      tripId,
      title: trip ? `${trip.title} Assistant` : "Travel Assistant Chat",
    });

    const userMessage = await assistantRepository.appendMessage({
      conversationId: conversation.id,
      role: "USER",
      content: input.message,
    });

    let replyMarkdown = "";
    let proposedAction = null;

    if (trip) {
      const systemPrompt = `You are TripCraft AI's controlled travel assistant.
You must NEVER fabricate prices, opening hours, coordinates, or claim edits were saved automatically.
You may either:
1. Request up to 3 read-only tools via "requestedTools" from [getWeather, searchPlaces, verifyPlace, calculateRoute, validateItinerary] if additional real-time data is needed, OR
2. Provide a concise grounded response in "replyMarkdown" and optionally a previewable "proposedAction" with cost & route diff metrics for user confirmation.
${!canEdit ? 'This user has VIEWER role: set "proposedAction" to null.' : ""}`;

      const firstPass = await generateStructuredJson({
        systemPrompt,
        userPrompt: JSON.stringify({
          userMessage: input.message,
          trip,
          budget,
          validation,
        }),
        zodSchema: assistantAiSchema,
        userId: user.id,
        tripId,
        operation: "ASSISTANT_CHAT_PASS_1",
      });

      if (firstPass.ok) {
        if (firstPass.data.requestedTools?.length) {
          const toolResults = {};
          for (const call of firstPass.data.requestedTools) {
            if (!toolCalls.includes(call.name)) toolCalls.push(call.name);
            try {
              toolResults[call.name] = await ASSISTANT_TOOLS[call.name]({
                tripId,
                userId: user.id,
                ...(call.args || {}),
              });
            } catch (err) {
              toolResults[call.name] = { error: err.message };
            }
          }

          const secondPass = await generateStructuredJson({
            systemPrompt:
              "Synthesize your final response using ONLY these verified server tool results. Never invent missing details.",
            userPrompt: JSON.stringify({
              userMessage: input.message,
              trip,
              budget,
              toolResults,
            }),
            zodSchema: assistantAiSchema,
            userId: user.id,
            tripId,
            operation: "ASSISTANT_CHAT_PASS_2",
          });

          if (secondPass.ok) {
            replyMarkdown = secondPass.data.replyMarkdown;
            proposedAction = canEdit ? secondPass.data.proposedAction || null : null;
          }
        } else {
          replyMarkdown = firstPass.data.replyMarkdown;
          proposedAction = canEdit ? firstPass.data.proposedAction || null : null;
        }
      }
    }

    if (!replyMarkdown) {
      const fallback = await buildRuleBasedReply({
        trip,
        budget,
        validation,
        message: input.message,
        canEdit,
        userId: user.id,
      });
      replyMarkdown = fallback.replyMarkdown;
      proposedAction = fallback.proposedAction;
      for (const tool of fallback.toolCalls) {
        if (!toolCalls.includes(tool)) toolCalls.push(tool);
      }
    }

    if (proposedAction && canEdit) {
      proposalActionSchema.parse(proposedAction);
      if (!proposedAction.diff) {
        const beforeCost = proposedAction.beforeCost ?? budget?.estimatedActivitiesCost ?? null;
        const afterCost = proposedAction.afterCost ?? beforeCost;
        proposedAction.diff = {
          addedPlaces:
            proposedAction.type === "ADD_ACTIVITY" && proposedAction.payload?.title
              ? [proposedAction.payload.title]
              : [],
          removedPlaces: [],
          budgetDelta:
            beforeCost !== null && afterCost !== null ? roundMoney(afterCost - beforeCost) : null,
          travelTimeDeltaMin: 0,
          constraintWarnings: [],
        };
      }
    } else {
      proposedAction = null;
    }

    const assistantMessage = await assistantRepository.appendMessage({
      conversationId: conversation.id,
      role: "ASSISTANT",
      content: replyMarkdown,
      toolCalls,
      proposalJson: proposedAction,
      proposalStatus: proposedAction ? "PENDING" : null,
      expectedTripVersion: trip?.version ?? null,
    });

    return {
      conversationId: conversation.id,
      userMessage: serializeMessageDto(userMessage),
      assistantMessage: serializeMessageDto(assistantMessage),
    };
  },

  async applyProposal({ user, messageId, rawInput }) {
    const { decision } = applyDecisionSchema.parse(rawInput);

    const msg = await prisma.message.findFirst({
      where: {
        id: messageId,
        conversation: { userId: user.id },
      },
      include: { conversation: { select: { tripId: true, userId: true } } },
    });

    if (!msg) throw new NotFoundError("Assistant proposal message not found.");
    if (!msg.proposalJson) throw new BadRequestError("No proposed action attached to this message.");
    if (msg.proposalStatus !== "PENDING") {
      throw new ConflictError("This assistant proposal has already been processed.");
    }

    if (decision === "DISMISS") {
      await assistantRepository.claimProposalTx(prisma, msg.id, "DISMISSED");
      return { status: "DISMISSED", proposalStatus: "DISMISSED" };
    }

    const tripId = msg.conversation.tripId;
    if (!tripId) throw new BadRequestError("Missing trip context for proposal.");

    const { trip } = await requireTripAccess(tripId, "EDITOR");
    if (msg.expectedTripVersion !== null && msg.expectedTripVersion !== trip.version) {
      throw new ConflictError(
        "The trip was modified after this proposal was created. Ask the assistant to generate an updated proposal."
      );
    }

    const action = proposalActionSchema.parse(msg.proposalJson);

    if (action.type === "REGENERATE_DAY" || action.type === "CHANGE_TRANSPORT_MODE" || action.type === "UPDATE_TIMING_CONSTRAINTS") {
      await assistantRepository.claimProposalTx(prisma, msg.id, "APPLIED");
      try {
        if (action.type === "CHANGE_TRANSPORT_MODE") {
          const rest = (trip.transportModes || []).filter((m) => m !== action.payload.transportMode);
          await prisma.trip.update({
            where: { id: tripId },
            data: { transportModes: [action.payload.transportMode, ...rest] },
          });
        } else if (action.type === "UPDATE_TIMING_CONSTRAINTS") {
          const { extendDays, ...patch } = action.payload;
          const extra = {};
          if (extendDays) {
            const nextEnd = new Date(trip.endDate);
            nextEnd.setUTCDate(nextEnd.getUTCDate() + extendDays);
            extra.endDate = nextEnd;
            extra.localEndDate = nextEnd.toISOString().slice(0, 10);
            extra.durationDays = trip.durationDays + extendDays;
          }
          await prisma.trip.update({
            where: { id: tripId },
            data: { ...patch, ...extra },
          });
        }
        await runItineraryGeneration({
          tripId,
          userId: user.id,
          targetDayNumber: action.type === "REGENERATE_DAY" ? action.payload.dayNumber : null,
          proposalId: msg.id,
        });
      } catch (err) {
        await prisma.message.updateMany({
          where: { id: msg.id, proposalStatus: "APPLIED" },
          data: { proposalStatus: "PENDING", appliedAt: null },
        });
        throw err;
      }
    } else {
      let route = null;
      if (action.type === "OPTIMIZE_ROUTE") {
        const pref = trip.transportModes?.includes("WALKING") && trip.transportModes.length === 1
          ? "WALKING"
          : trip.transportModes?.includes("PUBLIC_TRANSPORT") || trip.transportModes?.includes("METRO")
            ? "TRANSIT"
            : "DRIVING";
        route = await itineraryService.optimizeDay(tripId, user.id, {
          dayId: action.payload.dayId,
          mode: pref,
          commit: false,
        });
      }

      await prisma.$transaction(async (tx) => {
        const claimed = await tx.trip.updateMany({
          where: { id: tripId, version: trip.version },
          data: { version: { increment: 1 } },
        });
        if (claimed.count === 0) {
          throw new ConflictError("Trip version changed concurrently. Please retry.");
        }
        await assistantRepository.claimProposalTx(tx, msg.id, "APPLIED");
        await applyTripActionTx(tx, trip, action, route);
      });
    }

    const postValidation = await ASSISTANT_TOOLS.validateItinerary({ tripId });

    await recordAuditLog({
      tripId,
      userId: user.id,
      action: "AI_PROPOSAL_APPLIED",
      entityType: "Trip",
      entityId: tripId,
      details: {
        messageId: msg.id,
        type: action.type,
        summary: msg.proposalJson.summary ?? null,
      },
    });

    await publishTripEvent(
      tripId,
      action.type === "UPDATE_BUDGET" ? "expenses.updated" : "itinerary.updated",
      { actorId: user.id }
    );

    return {
      status: "APPLIED",
      proposalStatus: "APPLIED",
      tripId,
      warnings: postValidation.warnings,
    };
  },
};
