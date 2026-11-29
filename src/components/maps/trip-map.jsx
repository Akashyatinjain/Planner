"use client";

import { useEffect, useRef } from "react";
import {
  FullscreenControl,
  GeolocateControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { DAY_ROUTE_COLORS } from "@/lib/constants";

const DEFAULT_STYLE =
  process.env.NEXT_PUBLIC_MAPLIBRE_STYLE || "https://demotiles.maplibre.org/style.json";

export function TripMap({
  destinationLat,
  destinationLng,
  destinationName,
  days = [],
  selectedDayNumber = null,
  heightClass = "h-[520px]",
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const visibleDays = selectedDayNumber
      ? days.filter((d) => d.dayNumber === selectedDayNumber)
      : days;

    const allPoints = [];
    for (const d of visibleDays) {
      for (const a of d.activities || []) {
        if (a.latitude !== null && a.latitude !== undefined && a.longitude !== null && a.longitude !== undefined) {
          allPoints.push({
            ...a,
            dayNumber: d.dayNumber,
          });
        }
      }
    }

    const centerLng = allPoints[0]?.longitude ?? destinationLng ?? 77.1892;
    const centerLat = allPoints[0]?.latitude ?? destinationLat ?? 32.2432;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: DEFAULT_STYLE,
      center: [centerLng, centerLat],
      zoom: allPoints.length > 0 ? 11 : 9,
      attributionControl: true,
    });
    mapRef.current = map;

    map.addControl(new NavigationControl(), "top-right");
    map.addControl(new FullscreenControl(), "top-right");
    map.addControl(
      new GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: false,
      }),
      "top-right"
    );

    const bounds = new LngLatBounds();

    // Destination center pin when no activity pins exist
    if (allPoints.length === 0 && destinationLat && destinationLng) {
      new Marker({ color: "#047857" })
        .setLngLat([destinationLng, destinationLat])
        .setPopup(new Popup({ offset: 18 }).setHTML(`<strong>${destinationName}</strong>`))
        .addTo(map);
    }

    // Add numbered markers per day
    for (const day of visibleDays) {
      const color = DAY_ROUTE_COLORS[(day.dayNumber - 1) % DAY_ROUTE_COLORS.length];
      const dayCoords = [];
      let stopIndex = 0;

      for (const act of day.activities || []) {
        if (act.latitude === null || act.latitude === undefined || act.longitude === null || act.longitude === undefined) {
          continue;
        }
        stopIndex += 1;
        const coord = [act.longitude, act.latitude];
        dayCoords.push(coord);
        bounds.extend(coord);

        const el = document.createElement("div");
        el.className =
          "flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow-md cursor-pointer";
        el.style.backgroundColor = color;
        el.textContent = String(stopIndex);

        const popupHtml = `
          <div style="min-width:160px;">
            <div style="font-size:11px;font-weight:600;color:${color};">Day ${day.dayNumber} • Stop ${stopIndex}</div>
            <div style="font-weight:700;margin-top:2px;">${act.title}</div>
            <div style="font-size:11px;color:#64748b;margin-top:2px;">${act.locationName || ""}</div>
            ${act.startTime ? `<div style="font-size:11px;margin-top:4px;">${act.startTime} – ${act.endTime || ""}</div>` : ""}
          </div>
        `;

        new Marker({ element: el })
          .setLngLat(coord)
          .setPopup(new Popup({ offset: 18 }).setHTML(popupHtml))
          .addTo(map);
      }
    }

    map.on("load", () => {
      for (const day of visibleDays) {
        const color = DAY_ROUTE_COLORS[(day.dayNumber - 1) % DAY_ROUTE_COLORS.length];
        const fallbackCoords = (day.activities || [])
          .filter((a) => a.latitude !== null && a.latitude !== undefined && a.longitude !== null && a.longitude !== undefined)
          .map((a) => [a.longitude, a.latitude]);

        const coords =
          day.routePolyline?.coordinates?.length >= 2 ? day.routePolyline.coordinates : fallbackCoords;

        if (coords.length < 2) continue;

        const sourceId = `route-day-${day.dayNumber}`;
        if (!map.getSource(sourceId)) {
          map.addSource(sourceId, {
            type: "geojson",
            data: {
              type: "Feature",
              geometry: {
                type: "LineString",
                coordinates: coords,
              },
            },
          });

          map.addLayer({
            id: `layer-${sourceId}`,
            type: "line",
            source: sourceId,
            layout: {
              "line-join": "round",
              "line-cap": "round",
            },
            paint: {
              "line-color": color,
              "line-width": 4,
              "line-opacity": 0.85,
            },
          });
        }
      }

      if (allPoints.length >= 2) {
        map.fitBounds(bounds, { padding: 52, maxZoom: 13 });
      }
    });

    return () => {
      map.remove();
    };
  }, [destinationLat, destinationLng, destinationName, days, selectedDayNumber]);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div ref={containerRef} className={`w-full ${heightClass}`} aria-label="Interactive trip map" />
    </div>
  );
}
