import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { prisma } from "../db";

export function getActiveAiProvider() {
  const configured = (process.env.AI_PROVIDER || "gemini").toLowerCase();
  if (configured === "openai" && process.env.OPENAI_API_KEY) return "openai";
  if (configured === "gemini" && process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.OPENAI_API_KEY) return "openai";
  return "none";
}

function extractJsonBlock(rawText) {
  const text = String(rawText || "").trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1) {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  }
  return JSON.parse(candidate);
}

async function logUsage({
  userId = null,
  tripId = null,
  provider,
  model,
  operation,
  promptTokens = 0,
  completionTokens = 0,
  latencyMs = 0,
  success = true,
  errorMessage = null,
}) {
  try {
    await prisma.apiUsageLog.create({
      data: {
        userId,
        tripId,
        provider,
        model,
        operation,
        promptTokens,
        completionTokens,
        estimatedCostUsd: ((promptTokens + completionTokens) * 0.0000005).toFixed(6),
        latencyMs,
        success,
        errorMessage,
      },
    });
  } catch {
    // Non-fatal logging failure
  }
}

/**
 * Provider-independent structured JSON generation across Gemini and OpenAI.
 */
export async function generateStructuredJson({
  systemPrompt,
  userPrompt,
  zodSchema,
  userId = null,
  tripId = null,
  operation = "ITINERARY_GENERATION",
}) {
  const provider = getActiveAiProvider();
  if (provider === "none") {
    return {
      ok: false,
      provider: "none",
      reason: "NO_API_KEY",
    };
  }

  const startedAt = Date.now();

  try {
    let rawText = "";
    let promptTokens = 0;
    let completionTokens = 0;
    let modelName = "";

    if (provider === "gemini") {
      modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: modelName,
        contents: `${systemPrompt}\n\n${userPrompt}`,
        config: {
          responseMimeType: "application/json",
          temperature: 0.4,
        },
      });
      rawText = response.text || "";
      promptTokens = response.usageMetadata?.promptTokenCount || 0;
      completionTokens = response.usageMetadata?.candidatesTokenCount || 0;
    } else {
      modelName = process.env.OPENAI_MODEL || "gpt-4o-mini";
      const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      const completion = await client.chat.completions.create({
        model: modelName,
        response_format: { type: "json_object" },
        temperature: 0.4,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      });
      rawText = completion.choices?.[0]?.message?.content || "";
      promptTokens = completion.usage?.prompt_tokens || 0;
      completionTokens = completion.usage?.completion_tokens || 0;
    }

    const parsedJson = extractJsonBlock(rawText);
    const validated = zodSchema.parse(parsedJson);

    await logUsage({
      userId,
      tripId,
      provider,
      model: modelName,
      operation,
      promptTokens,
      completionTokens,
      latencyMs: Date.now() - startedAt,
      success: true,
    });

    return {
      ok: true,
      provider,
      model: modelName,
      data: validated,
    };
  } catch (err) {
    await logUsage({
      userId,
      tripId,
      provider,
      model: provider === "gemini" ? process.env.GEMINI_MODEL || "gemini-2.5-flash" : process.env.OPENAI_MODEL || "gpt-4o-mini",
      operation,
      latencyMs: Date.now() - startedAt,
      success: false,
      errorMessage: err.message,
    });
    return {
      ok: false,
      provider,
      reason: err.message,
    };
  }
}

/**
 * Provider-independent conversational chat completion with JSON tool-calling support.
 */
export async function generateChatResponse({
  messages,
  systemPrompt,
  userId = null,
  tripId = null,
}) {
  const provider = getActiveAiProvider();
  if (provider === "none") {
    return {
      ok: false,
      provider: "none",
      reason: "NO_API_KEY",
    };
  }

  const startedAt = Date.now();
  try {
    let text = "";
    let modelName = "";
    let promptTokens = 0;
    let completionTokens = 0;

    if (provider === "gemini") {
      modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const transcript = messages
        .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
        .join("\n");
      const response = await ai.models.generateContent({
        model: modelName,
        contents: `${systemPrompt}\n\n${transcript}`,
        config: { temperature: 0.5 },
      });
      text = response.text || "";
      promptTokens = response.usageMetadata?.promptTokenCount || 0;
      completionTokens = response.usageMetadata?.candidatesTokenCount || 0;
    } else {
      modelName = process.env.OPENAI_MODEL || "gpt-4o-mini";
      const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      const completion = await client.chat.completions.create({
        model: modelName,
        temperature: 0.5,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
      });
      text = completion.choices?.[0]?.message?.content || "";
      promptTokens = completion.usage?.prompt_tokens || 0;
      completionTokens = completion.usage?.completion_tokens || 0;
    }

    await logUsage({
      userId,
      tripId,
      provider,
      model: modelName,
      operation: "ASSISTANT_CHAT",
      promptTokens,
      completionTokens,
      latencyMs: Date.now() - startedAt,
      success: true,
    });

    return { ok: true, provider, model: modelName, text };
  } catch (err) {
    await logUsage({
      userId,
      tripId,
      provider,
      model: "assistant",
      operation: "ASSISTANT_CHAT",
      latencyMs: Date.now() - startedAt,
      success: false,
      errorMessage: err.message,
    });
    return { ok: false, provider, reason: err.message };
  }
}
