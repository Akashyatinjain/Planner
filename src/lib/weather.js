import { cacheGet, cacheSet } from "./redis";

const OPENWEATHER_KEY = process.env.OPENWEATHER_API_KEY;

/**
 * Fetch current weather and 5-day daily forecast from OpenWeather API with Redis caching.
 */
export async function getWeatherForLocation({ latitude, longitude, startDate, endDate }) {
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined
  ) {
    return {
      available: false,
      reason: "Destination coordinates are unavailable.",
      current: null,
      daily: [],
    };
  }

  if (!OPENWEATHER_KEY) {
    return {
      available: false,
      reason: "OPENWEATHER_API_KEY is not configured.",
      current: null,
      daily: [],
    };
  }

  const cacheKey = `weather:${latitude.toFixed(2)}:${longitude.toFixed(2)}`;
  const cached = await cacheGet(cacheKey);
  if (cached) {
    return filterByTripDates(cached, startDate, endDate);
  }

  try {
    const [currentRes, forecastRes] = await Promise.all([
      fetch(
        `https://api.openweathermap.org/data/2.5/weather?lat=${latitude}&lon=${longitude}&units=metric&appid=${OPENWEATHER_KEY}`
      ),
      fetch(
        `https://api.openweathermap.org/data/2.5/forecast?lat=${latitude}&lon=${longitude}&units=metric&appid=${OPENWEATHER_KEY}`
      ),
    ]);

    if (!currentRes.ok || !forecastRes.ok) {
      return {
        available: false,
        reason: "Weather service temporarily unavailable.",
        current: null,
        daily: [],
      };
    }

    const currentJson = await currentRes.json();
    const forecastJson = await forecastRes.json();

    const current = {
      tempC: Math.round(currentJson.main?.temp ?? 0),
      feelsLikeC: Math.round(currentJson.main?.feels_like ?? 0),
      humidity: currentJson.main?.humidity ?? 0,
      windSpeedKmh: Math.round(((currentJson.wind?.speed ?? 0) * 3.6) * 10) / 10,
      condition: currentJson.weather?.[0]?.main || "Clear",
      description: currentJson.weather?.[0]?.description || "",
      icon: currentJson.weather?.[0]?.icon || "01d",
      sunrise: currentJson.sys?.sunrise
        ? new Date(currentJson.sys.sunrise * 1000).toISOString()
        : null,
      sunset: currentJson.sys?.sunset
        ? new Date(currentJson.sys.sunset * 1000).toISOString()
        : null,
    };

    // Group 3-hour forecast blocks into daily summaries
    const byDate = new Map();
    for (const item of forecastJson.list || []) {
      const dateStr = String(item.dt_txt || "").split(" ")[0];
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
      if (item.weather?.[0]) {
        bucket.conditions.push(item.weather[0]);
      }
    }

    const daily = Array.from(byDate.values()).map((b) => {
      const midCond = b.conditions[Math.floor(b.conditions.length / 2)] || b.conditions[0] || {};
      return {
        date: b.date,
        tempMinC: Math.round(Math.min(...b.temps)),
        tempMaxC: Math.round(Math.max(...b.temps)),
        humidity: Math.round(b.humidities.reduce((s, v) => s + v, 0) / b.humidities.length),
        windSpeedKmh:
          Math.round((b.winds.reduce((s, v) => s + v, 0) / b.winds.length) * 10) / 10,
        rainProbability: Math.max(...b.pops),
        condition: midCond.main || "Clear",
        description: midCond.description || "",
        sunrise: current.sunrise,
        sunset: current.sunset,
      };
    });

    const payload = {
      available: true,
      source: "OpenWeather",
      current,
      daily,
    };

    await cacheSet(cacheKey, payload, 7200);
    return filterByTripDates(payload, startDate, endDate);
  } catch (err) {
    console.warn("[WEATHER_FETCH_ERROR]", err.message);
    return {
      available: false,
      reason: "Unable to retrieve weather forecast.",
      current: null,
      daily: [],
    };
  }
}

function filterByTripDates(payload, startDate, endDate) {
  if (!startDate || !endDate || !payload.available) return payload;
  const startStr = new Date(startDate).toISOString().split("T")[0];
  const endStr = new Date(endDate).toISOString().split("T")[0];
  const matching = payload.daily.filter((d) => d.date >= startStr && d.date <= endStr);
  return {
    ...payload,
    tripDaily: matching,
    withinForecastWindow: matching.length > 0,
  };
}
