import { weatherIntegrationService } from "@/server/integrations/weather/weather.service";

export async function getWeatherForLocation({ latitude, longitude, startDate, endDate, timezone }) {
  return weatherIntegrationService.getWeather({
    latitude,
    longitude,
    startDate,
    endDate,
    timezone,
  });
}
