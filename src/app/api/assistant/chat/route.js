import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAuth, requireTripAccess } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { ASSISTANT_TOOLS } from "@/lib/ai/assistant-tools";
import { generateStructuredJson } from "@/lib/ai/provider";
import { formatMoney, roundMoney } from "@/lib/money";

const postSchema = z.object({
  tripId: z.string().nullable().optional(),
  message: z.string().trim().min(1).max(2000),
});

const assistantOutputSchema = z.object({
  replyMarkdown: z.string(),
  proposedAction: z
    .object({
      type: z.enum([
        "UPDATE_ACTIVITY",
        "REMOVE_ACTIVITY",
        "ADD_ACTIVITY",
        "REGENERATE_DAY",
        "OPTIMIZE_ROUTE",
        "UPDATE_BUDGET",
      ]),
      summary: z.string(),
      payload: z.record(z.any()),
      beforeCost: z.number().optional(),
      afterCost: z.number().optional(),
    })
    .nullable()
    .optional(),
});

async function buildRuleBasedAssistantReply({ tripId, message }) {
  const lower = message.toLowerCase();
  const toolLogs = [];

  if (!tripId) {
    return {
      replyMarkdown:
        "Select a trip from the dropdown above so I can inspect its itinerary, budget, places, and weather forecast before proposing edits.",
      toolCalls: toolLogs,
      proposedAction: null,
    };
  }

  const trip = await ASSISTANT_TOOLS.getTripDetails({ tripId });
  const budget = await ASSISTANT_TOOLS.calculateBudget({ tripId });
  toolLogs.push("getTripDetails", "calculateBudget");

  // Weather intent
  if (lower.includes("weather") || lower.includes("rain") || lower.includes("outdoor")) {
    const weather = await ASSISTANT_TOOLS.getWeather({ tripId });
    toolLogs.push("getWeather");
    if (!weather.available) {
      return {
        replyMarkdown: `Weather forecast is currently unavailable (${weather.reason}). If you expect rain during your trip to **${trip.destinationName}**, I can swap outdoor stops for indoor museums and cafés—just click **Confirm** if you'd like to regenerate Day 1 with indoor focus.`,
        toolCalls: toolLogs,
        proposedAction: {
          type: "REGENERATE_DAY",
          summary: "Regenerate Day 1 prioritizing indoor/rain-safe venues",
          payload: { tripId, dayNumber: 1, reason: "Weather-safe backup" },
        },
      };
    }
    const summaryLines = (weather.daily || [])
      .slice(0, 3)
      .map(
        (d) =>
          `- **${d.date}**: ${d.tempMinC}°–${d.tempMaxC}°C, ${d.condition} (Rain chance: ${d.rainProbability}%)`
      )
      .join("\n");
    return {
      replyMarkdown: `Here is the forecast for **${trip.destinationName}**:\n\n${summaryLines}\n\nLet me know if you want to swap any outdoor day to indoor highlights.`,
      toolCalls: toolLogs,
      proposedAction: null,
    };
  }

  // Route optimization intent
  if (lower.includes("route") || lower.includes("optimize") || lower.includes("distance")) {
    const targetDay = lower.includes("day 2") || lower.includes("tomorrow") ? 2 : 1;
    const dayObj = trip.days.find((d) => d.dayNumber === targetDay) || trip.days[0];
    if (dayObj) {
      const opt = await ASSISTANT_TOOLS.optimizeRoute({
        tripId,
        dayNumber: dayObj.dayNumber,
      });
      toolLogs.push("optimizeRoute");
      return {
        replyMarkdown: `I analyzed **Day ${dayObj.dayNumber}** using Nearest-Neighbor + 2-opt routing:\n\n- Original distance: **${opt.originalDistanceKm} km**\n- Optimized distance: **${opt.optimizedDistanceKm} km**\n- Potential savings: **${opt.distanceSavedKm} km** (${opt.timeSavedMin} mins)\n\nConfirm below if you'd like me to save this optimized order.`,
        toolCalls: toolLogs,
        proposedAction: {
          type: "OPTIMIZE_ROUTE",
          summary: `Apply optimized route order to Day ${dayObj.dayNumber} (save ${opt.distanceSavedKm} km)`,
          payload: { tripId, dayId: dayObj.id, dayNumber: dayObj.dayNumber },
        },
      };
    }
  }

  // Nearby restaurants / places / adventure / religious intent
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
    const placesRes = await ASSISTANT_TOOLS.suggestActivities({ tripId, category });
    toolLogs.push("suggestActivities");

    const day1 = trip.days[0];
    const firstPlace = placesRes.places[0];
    const placesList = placesRes.places
      .slice(0, 4)
      .map((p) => `- **${p.name}** — ${p.address || trip.destinationName}`)
      .join("\n");

    return {
      replyMarkdown:
        placesRes.places.length > 0
          ? `Here are verified **${category}** places near **${trip.destinationName}** from Geoapify:\n\n${placesList}\n\n${day1 ? `Would you like me to add **${firstPlace.name}** to Day ${day1.dayNumber}?` : ""}`
          : `Geoapify places returned no cached matches right now (configure \`GEOAPIFY_API_KEY\` for live place lookup). You can still add a custom **${category}** activity directly to Day 1 below.`,
      toolCalls: toolLogs,
      proposedAction: day1
        ? {
            type: "ADD_ACTIVITY",
            summary: `Add "${firstPlace?.name || `${category} Highlight`}" to Day ${day1.dayNumber}`,
            payload: {
              tripId,
              dayId: day1.id,
              title: firstPlace?.name || `${trip.destinationName} ${category} Experience`,
              locationName: firstPlace?.address || trip.destinationName,
              latitude: firstPlace?.latitude ?? null,
              longitude: firstPlace?.longitude ?? null,
              estimatedCost: 500,
              activityType: category.toUpperCase().replace(/\s+/g, "_"),
            },
            beforeCost: budget.estimatedActivitiesCost,
            afterCost: roundMoney(budget.estimatedActivitiesCost + 500),
          }
        : null,
    };
  }

  // Budget reduction intent
  if (lower.includes("reduce") || lower.includes("cheaper") || lower.includes("budget")) {
    const allActs = trip.days.flatMap((d) => d.activities);
    const priciest = [...allActs].sort((a, b) => b.estimatedCost - a.estimatedCost)[0];
    const matchNum = message.match(/(\d[\d,]*)/);
    const reduction = matchNum ? Number(matchNum[1].replace(/,/g, "")) : 2000;
    const newBudget = Math.max(1000, roundMoney(budget.totalBudget - reduction));

    if (priciest && priciest.estimatedCost > 0) {
      const halvedCost = Math.round(priciest.estimatedCost * 0.5);
      return {
        replyMarkdown: `Your current allocated budget is **${formatMoney(budget.totalBudget, trip.currency)}** and estimated activities total **${formatMoney(budget.estimatedActivitiesCost, trip.currency)}**.\n\nTo trim costs:\n1. Lower **${priciest.title}** from ${formatMoney(priciest.estimatedCost, trip.currency)} to ${formatMoney(halvedCost, trip.currency)} by choosing standard/public options.\n2. Update your target budget cap to **${formatMoney(newBudget, trip.currency)}**.\n\nConfirm below to apply the activity cost adjustment.`,
        toolCalls: toolLogs,
        proposedAction: {
          type: "UPDATE_ACTIVITY",
          summary: `Reduce "${priciest.title}" estimated cost to ${formatMoney(halvedCost, trip.currency)}`,
          payload: {
            tripId,
            activityId: priciest.id,
            updates: { estimatedCost: halvedCost },
          },
          beforeCost: budget.estimatedActivitiesCost,
          afterCost: roundMoney(
            budget.estimatedActivitiesCost - (priciest.estimatedCost - halvedCost)
          ),
        },
      };
    }

    return {
      replyMarkdown: `Your current budget for **${trip.title}** is **${formatMoney(budget.totalBudget, trip.currency)}**. Would you like to adjust the total budget to **${formatMoney(newBudget, trip.currency)}**?`,
      toolCalls: toolLogs,
      proposedAction: {
        type: "UPDATE_BUDGET",
        summary: `Set trip budget to ${formatMoney(newBudget, trip.currency)}`,
        payload: { tripId, totalBudget: newBudget },
        beforeCost: budget.totalBudget,
        afterCost: newBudget,
      },
    };
  }

  // Packing intent
  if (lower.includes("pack")) {
    return {
      replyMarkdown: `Recommended packing essentials for **${trip.destinationName}** (${trip.pace.toLowerCase()} pace):\n\n- Weather-layered outerwear & comfortable walking shoes\n- Portable power bank, universal adapter, and offline maps\n- Reusable water bottle, personal medications, and digital ID copies\n- Daypack for excursions`,
      toolCalls: toolLogs,
      proposedAction: null,
    };
  }

  return {
    replyMarkdown: `I'm connected to **${trip.title}** (${trip.days.length} planned days, budget **${formatMoney(budget.totalBudget, trip.currency)}**, estimated activities **${formatMoney(budget.estimatedActivitiesCost, trip.currency)}**).\n\nTry asking me to:\n- *"Optimize Day 1 route"*\n- *"Find nearby local food places"*\n- *"Check weather forecast for outdoor stops"*\n- *"Reduce my budget by 2000"*`,
    toolCalls: toolLogs,
    proposedAction: null,
  };
}

export async function GET(request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const tripId = searchParams.get("tripId") || null;

    if (tripId) {
      await requireTripAccess(tripId, "VIEWER");
    }

    const messages = await prisma.chatMessage.findMany({
      where: {
        userId: user.id,
        tripId,
      },
      orderBy: { createdAt: "asc" },
      take: 100,
    });

    return apiSuccess({ messages });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const user = await requireAuth();
    const body = await readJson(request);
    const { tripId, message } = postSchema.parse(body);

    let tripContext = null;
    let budgetContext = null;
    const toolCalls = [];

    if (tripId) {
      tripContext = await ASSISTANT_TOOLS.getTripDetails({ tripId });
      budgetContext = await ASSISTANT_TOOLS.calculateBudget({ tripId });
      toolCalls.push("getTripDetails", "calculateBudget");
    }

    // Persist user message
    const userMsg = await prisma.chatMessage.create({
      data: {
        userId: user.id,
        tripId: tripId || null,
        role: "USER",
        content: message,
      },
    });

    let replyMarkdown = "";
    let proposedAction = null;

    if (tripContext) {
      const systemPrompt = `You are TripCraft AI's conversational travel assistant.
You are helping with a specific trip. You must NEVER claim database edits have been applied; instead propose changes in "proposedAction" for user confirmation.
Return JSON matching { "replyMarkdown": string, "proposedAction": { "type": "UPDATE_ACTIVITY" | "REMOVE_ACTIVITY" | "ADD_ACTIVITY" | "REGENERATE_DAY" | "OPTIMIZE_ROUTE" | "UPDATE_BUDGET", "summary": string, "payload": object, "beforeCost"?: number, "afterCost"?: number } | null }.`;

      const aiRes = await generateStructuredJson({
        systemPrompt,
        userPrompt: JSON.stringify({
          userMessage: message,
          trip: tripContext,
          budget: budgetContext,
        }),
        zodSchema: assistantOutputSchema,
        userId: user.id,
        tripId,
        operation: "ASSISTANT_CHAT",
      });

      if (aiRes.ok) {
        replyMarkdown = aiRes.data.replyMarkdown;
        proposedAction = aiRes.data.proposedAction || null;
      }
    }

    if (!replyMarkdown) {
      const fallback = await buildRuleBasedAssistantReply({ tripId, message });
      replyMarkdown = fallback.replyMarkdown;
      proposedAction = fallback.proposedAction;
      for (const t of fallback.toolCalls) {
        if (!toolCalls.includes(t)) toolCalls.push(t);
      }
    }

    const assistantMsg = await prisma.chatMessage.create({
      data: {
        userId: user.id,
        tripId: tripId || null,
        role: "ASSISTANT",
        content: replyMarkdown,
        toolCalls,
        proposedAction: proposedAction || undefined,
        actionStatus: proposedAction ? "PENDING" : null,
      },
    });

    return apiSuccess({ userMessage: userMsg, assistantMessage: assistantMsg }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const tripId = searchParams.get("tripId") || null;

    await prisma.chatMessage.deleteMany({
      where: {
        userId: user.id,
        tripId,
      },
    });

    return apiSuccess({ cleared: true });
  } catch (error) {
    return handleApiError(error);
  }
}
