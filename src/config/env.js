import { z } from "zod";
import { DEFAULT_MAP_STYLE, resolveMapStyle } from "./map-style.js";

const emptyToUndefined = (val) => (typeof val === "string" && val.trim() === "" ? undefined : val);

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  NEXT_PUBLIC_APP_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  NEXT_PUBLIC_APP_NAME: z.string().default("TripCraft AI"),

  DATABASE_URL: z.preprocess(emptyToUndefined, z.string().optional()),
  REDIS_URL: z.preprocess(emptyToUndefined, z.string().optional()),

  AUTH_SECRET: z.preprocess(emptyToUndefined, z.string().min(16).optional()),
  AUTH_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  AUTH_GOOGLE_ID: z.preprocess(emptyToUndefined, z.string().optional()),
  AUTH_GOOGLE_SECRET: z.preprocess(emptyToUndefined, z.string().optional()),

  AI_PROVIDER: z.enum(["gemini", "openai", "auto", "none"]).default("auto"),
  AI_MODEL: z.preprocess(emptyToUndefined, z.string().optional()),
  GEMINI_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
  OPENAI_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  OPENAI_MODEL: z.string().default("gpt-4o-mini"),

  PLACES_PROVIDER: z.enum(["auto", "google", "geoapify", "fixture"]).default("auto"),
  ROUTES_PROVIDER: z.enum(["auto", "google", "openrouteservice", "approximate"]).default("auto"),
  GOOGLE_MAPS_SERVER_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  GEOAPIFY_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  OPENROUTESERVICE_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  NEXT_PUBLIC_MAPLIBRE_STYLE: z.string().default(DEFAULT_MAP_STYLE).transform(resolveMapStyle),

  OPENWEATHER_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  HOTEL_PROVIDER_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  TRANSPORT_PROVIDER_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),

  ABLY_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  EMAIL_PROVIDER_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  RESEND_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  EMAIL_FROM: z.string().default("TripCraft AI <noreply@tripcraft.ai>"),

  CLOUDINARY_CLOUD_NAME: z.preprocess(emptyToUndefined, z.string().optional()),
  CLOUDINARY_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  CLOUDINARY_API_SECRET: z.preprocess(emptyToUndefined, z.string().optional()),

  SENTRY_DSN: z.preprocess(emptyToUndefined, z.string().url().optional()),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  TRUST_PROXY: z.preprocess((v) => v === "true" || v === true, z.boolean()).default(false),
  INLINE_JOB_FALLBACK: z
    .preprocess((v) => v !== "false" && v !== false, z.boolean())
    .default(true),
  DAILY_USER_AI_QUOTA_USD: z.coerce.number().positive().default(1.0),
  DAILY_GLOBAL_AI_QUOTA_USD: z.coerce.number().positive().default(25.0),
});

let cachedEnv = null;
let cachedRaw = null;

/**
 * Validate and return normalized server configuration.
 * Enforces strict required secrets at production runtime while skipping build-phase errors.
 * @param {Record<string, unknown>} [overrideEnv]
 */
export function getServerEnv(overrideEnv) {
  const source = overrideEnv || process.env;
  if (!overrideEnv && cachedEnv && cachedRaw === source.NODE_ENV + (source.AUTH_SECRET || "")) {
    return cachedEnv;
  }

  const parsed = serverEnvSchema.safeParse(source);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const data = parsed.data;
  const isBuildPhase = source.NEXT_PHASE === "phase-production-build";

  if (data.NODE_ENV === "production" && !isBuildPhase) {
    const missing = [];
    if (!data.DATABASE_URL) missing.push("DATABASE_URL");
    if (!data.AUTH_SECRET) missing.push("AUTH_SECRET");
    if (missing.length > 0) {
      throw new Error(
        `Missing mandatory production environment variables: ${missing.join(", ")}`
      );
    }
  }

  const normalized = {
    ...data,
    effectiveAppUrl:
      data.APP_URL || data.AUTH_URL || data.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    effectiveEmailApiKey: data.EMAIL_PROVIDER_API_KEY || data.RESEND_API_KEY || null,
    capabilities: {
      database: Boolean(data.DATABASE_URL),
      redis: Boolean(data.REDIS_URL),
      googleOAuth: Boolean(data.AUTH_GOOGLE_ID && data.AUTH_GOOGLE_SECRET),
      gemini: Boolean(data.GEMINI_API_KEY),
      openai: Boolean(data.OPENAI_API_KEY),
      googlePlaces: Boolean(data.GOOGLE_MAPS_SERVER_API_KEY),
      googleRoutes: Boolean(data.GOOGLE_MAPS_SERVER_API_KEY),
      geoapify: Boolean(data.GEOAPIFY_API_KEY),
      openRouteService: Boolean(data.OPENROUTESERVICE_API_KEY),
      openWeather: Boolean(data.OPENWEATHER_API_KEY),
      hotels: Boolean(data.HOTEL_PROVIDER_API_KEY),
      transport: Boolean(data.TRANSPORT_PROVIDER_API_KEY),
      email: Boolean(data.EMAIL_PROVIDER_API_KEY || data.RESEND_API_KEY),
      cloudinary: Boolean(
        data.CLOUDINARY_CLOUD_NAME && data.CLOUDINARY_API_KEY && data.CLOUDINARY_API_SECRET
      ),
      ably: Boolean(data.ABLY_API_KEY),
      sentry: Boolean(data.SENTRY_DSN),
    },
  };

  if (!overrideEnv) {
    cachedEnv = normalized;
    cachedRaw = source.NODE_ENV + (source.AUTH_SECRET || "");
  }
  return normalized;
}

/**
 * Reset cached environment snapshot (useful in tests).
 */
export function resetEnvCache() {
  cachedEnv = null;
  cachedRaw = null;
}

/**
 * Public, browser-safe environment values only.
 */
export function getPublicEnv() {
  return {
    appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    appName: process.env.NEXT_PUBLIC_APP_NAME || "TripCraft AI",
    maplibreStyle: resolveMapStyle(process.env.NEXT_PUBLIC_MAPLIBRE_STYLE),
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "",
  };
}
