import {
  fetchExternalJson,
  logProviderCall,
  withCircuitBreaker,
  withSingleflightCache,
} from "@/server/integrations/resilience";

function toLocalDateStr(epochSeconds, timezone = "Asia/Kolkata") {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(epochSeconds * 1000));
  } catch {
    return new Date(epochSeconds * 1000).toISOString().slice(0, 10);
  }
}

export const weatherIntegrationService = {
  async getWeather({
    latitude,
    longitude,
    startDate,
    endDate,
    timezone = "Asia/Kolkata",
    userId = null,
    tripId = null,
  }) {
    if (latitude == null || longitude == null) {
      return {
        available: false,
        verificationStatus: "UNAVAILABLE",
        forecastStatus: "NO_COORDINATES",
        reason: "Destination coordinates are unavailable.",
        current: null,
        daily: [],
      };
    }

    const startStr = startDate ? new Date(startDate).toISOString().slice(0, 10) : null;
    const endStr = endDate ? new Date(endDate).toISOString().slice(0, 10) : null;

    // 5-day forecast horizon check (OpenWeather 5-day / 3-hour endpoint limit)
    const maxHorizonDate = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    if (startStr && startStr > maxHorizonDate) {
      return {
        available: false,
        verificationStatus: "UNAVAILABLE",
        forecastStatus: "OUT_OF_HORIZON",
        reason:
          "Trip dates are beyond the supported 5-day live weather forecast horizon. Forecast updates automatically closer to departure.",
        current: null,
        daily: [],
      };
    }

    const key = process.env.OPENWEATHER_API_KEY;
    if (!key) {
      return {
        available: false,
        verificationStatus: "UNAVAILABLE",
        forecastStatus: "PROVIDER_UNCONFIGURED",
        reason: "Live weather forecast service is currently unavailable.",
        current: null,
        daily: [],
      };
    }

    const cacheKey = `weather:v2:${latitude.toFixed(2)}:${longitude.toFixed(2)}:${timezone}`;
    try {
      const payload = await withSingleflightCache(cacheKey, 3600, async () => {
        const started = Date.now();
        try {
          const [curRes, fcRes] = await withCircuitBreaker("openweather", () =>
            Promise.all([
              fetchExternalJson(
                `https://api.openweathermap.org/data/2.5/weather?lat=${latitude}&lon=${longitude}&units=metric&appid=${key}`,
                {},
                6000
              ),
              fetchExternalJson(
                `https://api.openweathermap.org/data/2.5/forecast?lat=${latitude}&lon=${longitude}&units=metric&appid=${key}`,
                {},
                6000
              ),
            ])
          );

          if (!curRes.ok || !fcRes.ok || !curRes.json || !fcRes.json) {
            throw new Error("OpenWeather fetch error");
          }

          await logProviderCall({
            userId,
            tripId,
            provider: "openweather",
            operation: "forecast5Day",
            latencyMs: Date.now() - started,
            success: true,
          });

          const curJson = curRes.json;
          const current = {
            tempC: Math.round(curJson.main?.temp ?? 0),
            feelsLikeC: Math.round(curJson.main?.feels_like ?? 0),
            humidity: curJson.main?.humidity ?? 0,
            windSpeedKmh: Math.round((curJson.wind?.speed ?? 0) * 3.6 * 10) / 10,
            condition: curJson.weather?.[0]?.main || "Clear",
            description: curJson.weather?.[0]?.description || "",
            icon: curJson.weather?.[0]?.icon || "01d",
            sunrise: curJson.sys?.sunrise
              ? new Date(curJson.sys.sunrise * 1000).toISOString()
              : null,
            sunset: curJson.sys?.sunset
              ? new Date(curJson.sys.sunset * 1000).toISOString()
              : null,
          };

          const byDate = new Map();
          for (const item of fcRes.json.list || []) {
            const dateStr = item.dt
              ? toLocalDateStr(item.dt, timezone)
              : String(item.dt_txt || "").split(" ")[0];
            if (!dateStr) continue;
            if (!byDate.has(dateStr)) {
              byDate.set(dateStr, {
                date: dateStr,
                temps: [],
                humidities: [],
                winds: [],
                pops: [],
                conditions: [],
              });
            }
            const bucket = byDate.get(dateStr);
            bucket.temps.push(item.main?.temp ?? 0);
            bucket.humidities.push(item.main?.humidity ?? 0);
            bucket.winds.push((item.wind?.speed ?? 0) * 3.6);
            bucket.pops.push(Math.round((item.pop ?? 0) * 100));
            if (item.weather?.[0]) bucket.conditions.push(item.weather[0]);
          }

          const daily = Array.from(byDate.values()).map((b) => {
            const midCond =
              b.conditions[Math.floor(b.conditions.length / 2)] || b.conditions[0] || {};
            return {
              date: b.date,
              tempMinC: Math.round(Math.min(...b.temps)),
              tempMaxC: Math.round(Math.max(...b.temps)),
              humidity: Math.round(
                b.humidities.reduce((s, v) => s + v, 0) / Math.max(1, b.humidities.length)
              ),
              windSpeedKmh:
                Math.round(
                  (b.winds.reduce((s, v) => s + v, 0) / Math.max(1, b.winds.length)) * 10
                ) / 10,
              rainProbability: Math.max(...b.pops),
              condition: midCond.main || "Clear",
              description: midCond.description || "",
            };
          });

          return {
            available: true,
            source: "OpenWeather",
            verificationStatus: "VERIFIED",
            forecastStatus: "LIVE_FORECAST",
            retrievedAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
            current,
            daily,
          };
        } catch (err) {
          await logProviderCall({
            userId,
            tripId,
            provider: "openweather",
            operation: "forecast5Day",
            latencyMs: Date.now() - started,
            success: false,
            errorMessage: err.message,
          });
          throw err;
        }
      });

      if (startStr && endStr) {
        const filtered = payload.daily.filter((d) => d.date >= startStr && d.date <= endStr);
        return {
          ...payload,
          daily: filtered.length ? filtered : payload.daily,
          forecastStatus: filtered.length ? "LIVE_FORECAST" : "PARTIAL_HORIZON",
        };
      }

      return payload;
    } catch {
      return {
        available: false,
        verificationStatus: "UNAVAILABLE",
        forecastStatus: "PROVIDER_ERROR",
        reason: "Unable to retrieve live weather forecast right now.",
        current: null,
        daily: [],
      };
    }
  },
};
