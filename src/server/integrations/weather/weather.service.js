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

function computeSeasonalClimateOutlook({ latitude, startDate }) {
  const dateObj = startDate ? new Date(startDate) : new Date();
  const month = Number.isNaN(dateObj.getTime()) ? 1 : dateObj.getMonth() + 1;
  const lat = Number(latitude ?? 23);

  const isMonsoon = month >= 6 && month <= 9;
  const isSummerPeak = month >= 4 && month <= 6;
  const isWinter = month === 12 || month <= 2;
  const isHighHimalayan = lat >= 30;

  let weatherRisk = "CLEAR";
  let condition = "Pleasant / Dry Season Outlook";
  let advisory = "Carry comfortable layers, sun protection, and confirm local conditions closer to departure.";
  let tempRangeC = "18–30";

  if (isHighHimalayan && isWinter) {
    weatherRisk = "COLD_SNOW_RISK";
    condition = "Alpine Cold / Possible Snowfall Outlook";
    tempRangeC = "-4–10";
    advisory = "Pack heavy woollens, thermal base layers, and waterproof boots; check road pass status daily.";
  } else if (isMonsoon && !isHighHimalayan) {
    weatherRisk = "RAIN_RISK";
    condition = "Monsoon / Frequent Showers Outlook";
    tempRangeC = "22–31";
    advisory = "Carry rain gear and waterproof pouches; keep indoor museums/markets handy for heavy showers.";
  } else if (isSummerPeak && lat < 30) {
    weatherRisk = "HEAT_RISK";
    condition = "Warm Summer Afternoon Outlook";
    tempRangeC = "26–41";
    advisory = "Prioritize outdoor sightseeing before 10:30 or after 16:30 and schedule midday hydration/indoor breaks.";
  } else if (isWinter) {
    weatherRisk = "CLEAR";
    condition = "Crisp Winter Tourist Season Outlook";
    tempRangeC = "11–25";
    advisory = "Ideal sightseeing weather; pack a light jacket for early mornings and evenings.";
  }

  return {
    verificationStatus: "SEASONAL_OUTLOOK",
    weatherRisk,
    condition,
    expectedTempRangeC: tempRangeC,
    advisory,
  };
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
    const seasonalOutlook = computeSeasonalClimateOutlook({ latitude, startDate });
    if (startStr && startStr > maxHorizonDate) {
      return {
        available: false,
        verificationStatus: "UNAVAILABLE",
        forecastStatus: "OUT_OF_HORIZON",
        reason:
          "Trip dates are beyond the supported 5-day live weather forecast horizon. Forecast updates automatically closer to departure.",
        seasonalOutlook,
        weatherRisk: seasonalOutlook.weatherRisk,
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
        seasonalOutlook,
        weatherRisk: seasonalOutlook.weatherRisk,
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
            const rainProbability = Math.max(...b.pops);
            const tempMaxC = Math.round(Math.max(...b.temps));
            const tempMinC = Math.round(Math.min(...b.temps));
            const condStr = midCond.main || "Clear";
            const weatherRisk =
              rainProbability >= 55 || /rain|thunderstorm|drizzle/i.test(condStr)
                ? "RAIN_RISK"
                : tempMinC <= 3 || /snow/i.test(condStr)
                  ? "COLD_SNOW_RISK"
                  : tempMaxC >= 37
                    ? "HEAT_RISK"
                    : "CLEAR";
            return {
              date: b.date,
              tempMinC,
              tempMaxC,
              humidity: Math.round(
                b.humidities.reduce((s, v) => s + v, 0) / Math.max(1, b.humidities.length)
              ),
              windSpeedKmh:
                Math.round(
                  (b.winds.reduce((s, v) => s + v, 0) / Math.max(1, b.winds.length)) * 10
                ) / 10,
              rainProbability,
              condition: condStr,
              description: midCond.description || "",
              weatherRisk,
            };
          });

          return {
            available: true,
            source: "OpenWeather",
            verificationStatus: "VERIFIED",
            forecastStatus: "LIVE_FORECAST",
            retrievedAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
            seasonalOutlook,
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
        seasonalOutlook,
        weatherRisk: seasonalOutlook.weatherRisk,
        current: null,
        daily: [],
      };
    }
  },
};
