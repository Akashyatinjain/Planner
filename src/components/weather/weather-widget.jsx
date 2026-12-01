"use client";

import { useEffect, useState } from "react";
import { CloudRain, CloudSun, Droplets, Sunrise, Sunset, Wind } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/api-client";

export function WeatherWidget({ tripId }) {
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setErrorMessage("");
    apiRequest(`/api/trips/${tripId}/weather`, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setWeather(data?.weather || null);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setErrorMessage(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [tripId, attempt]);

  if (loading) {
    return <Skeleton className="h-36 w-full rounded-2xl" />;
  }

  if (errorMessage || !weather?.available) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 p-4 text-xs text-muted-foreground">
          <CloudSun className="h-5 w-5 text-amber-500 shrink-0" />
          <span role="status">{errorMessage || weather?.reason || "Live forecast unavailable."}</span>
          {errorMessage && (
            <Button variant="outline" size="sm" onClick={() => setAttempt((value) => value + 1)}>
              Retry
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  const { current, daily = [] } = weather;
  const rainAlert = daily.some((d) => d.rainProbability >= 55);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <CloudSun className="h-4 w-4 text-amber-500" />
            Destination Weather ({weather.source})
          </CardTitle>
          {rainAlert && (
            <Badge variant="accent" className="gap-1">
              <CloudRain className="h-3 w-3" />
              Rain expected — keep indoor backups
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {current && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-muted/50 p-3 text-xs">
            <div>
              <div className="font-display text-2xl font-bold text-foreground">
                {current.tempC}°C
              </div>
              <div className="capitalize text-muted-foreground">{current.description}</div>
            </div>
            <div className="flex flex-wrap gap-4 text-muted-foreground">
              <span className="flex items-center gap-1">
                <Droplets className="h-3.5 w-3.5 text-sky-500" />
                {current.humidity}% humidity
              </span>
              <span className="flex items-center gap-1">
                <Wind className="h-3.5 w-3.5 text-teal-600" />
                {current.windSpeedKmh} km/h
              </span>
              {current.sunrise && (
                <span className="flex items-center gap-1">
                  <Sunrise className="h-3.5 w-3.5 text-amber-500" />
                  {new Date(current.sunrise).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              )}
              {current.sunset && (
                <span className="flex items-center gap-1">
                  <Sunset className="h-3.5 w-3.5 text-orange-500" />
                  {new Date(current.sunset).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              )}
            </div>
          </div>
        )}

        {daily.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {daily.slice(0, 5).map((d) => (
              <div key={d.date} className="rounded-xl border border-border p-2.5 text-xs">
                <div className="font-semibold text-foreground">
                  {new Date(d.date).toLocaleDateString("en-US", {
                    weekday: "short",
                    day: "numeric",
                  })}
                </div>
                <div className="mt-1 text-primary font-medium">
                  {d.tempMinC}° – {d.tempMaxC}°C
                </div>
                <div className="text-[11px] text-muted-foreground">{d.condition}</div>
                <div className="mt-1 text-[11px] text-sky-600 dark:text-sky-400">
                  Rain: {d.rainProbability}%
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
