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
import { Maximize2 } from "lucide-react";
import { DAY_ROUTE_COLORS } from "@/lib/constants";
import { Button } from "@/components/ui/button";

const configuredStyle = process.env.NEXT_PUBLIC_MAPLIBRE_STYLE;
const DEFAULT_STYLE = configuredStyle && configuredStyle !== "https://demotiles.maplibre.org/style.json"
  ? configuredStyle
  : "https://tiles.openfreemap.org/styles/liberty";

function escapeHtml(raw) {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function TripMap({
  destinationLat,
  destinationLng,
  destinationName,
  days = [],
  accommodations = [],
  selectedDayNumber = null,
  selectedActivityId = null,
  onSelectActivity = null,
  heightClass = "h-[520px]",
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const boundsRef = useRef(null);
  const markersByIdRef = useRef(new Map());

  function fitAllBounds() {
    if (mapRef.current && boundsRef.current && !boundsRef.current.isEmpty()) {
      mapRef.current.fitBounds(boundsRef.current, { padding: 48, maxZoom: 14, duration: 500 });
    }
  }

  useEffect(() => {
    if (!containerRef.current) return;

    const visibleDays = selectedDayNumber
      ? days.filter((d) => d.dayNumber === selectedDayNumber)
      : days;

    const allPoints = [];
    for (const d of visibleDays) {
      for (const a of d.activities || []) {
        if (a.latitude != null && a.longitude != null) {
          allPoints.push({ ...a, dayNumber: d.dayNumber });
        }
      }
    }

    const stayPoints = (accommodations || []).filter(
      (s) => s.latitude != null && s.longitude != null
    );

    const centerLng =
      allPoints[0]?.longitude ?? stayPoints[0]?.longitude ?? destinationLng ?? 77.1892;
    const centerLat =
      allPoints[0]?.latitude ?? stayPoints[0]?.latitude ?? destinationLat ?? 32.2432;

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
    boundsRef.current = bounds;
    const nextMarkerLookup = new Map();

    // Hotel / Accommodation pins
    for (const stay of stayPoints) {
      const coord = [stay.longitude, stay.latitude];
      bounds.extend(coord);

      const el = document.createElement("div");
      el.className =
        "flex h-7 w-7 items-center justify-center rounded-lg border-2 border-white bg-amber-600 text-[11px] font-bold text-white shadow-md cursor-pointer";
      el.textContent = "H";
      el.title = stay.name;

      const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${stay.latitude},${stay.longitude}`;
      const popupHtml = `
        <div style="min-width:170px;font-family:inherit;">
          <div style="font-size:10px;font-weight:700;color:#B45309;text-transform:uppercase;">Accommodation</div>
          <div style="font-weight:700;margin-top:2px;">${escapeHtml(stay.name)}</div>
          ${stay.address ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">${escapeHtml(stay.address)}</div>` : ""}
          <a href="${navUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;font-size:11px;color:#047857;font-weight:600;">Navigate in Maps →</a>
        </div>
      `;

      new Marker({ element: el })
        .setLngLat(coord)
        .setPopup(new Popup({ offset: 18 }).setHTML(popupHtml))
        .addTo(map);
    }

    // Destination center pin when empty
    if (allPoints.length === 0 && stayPoints.length === 0 && destinationLat && destinationLng) {
      new Marker({ color: "#047857" })
        .setLngLat([destinationLng, destinationLat])
        .setPopup(
          new Popup({ offset: 18 }).setHTML(`<strong>${escapeHtml(destinationName)}</strong>`)
        )
        .addTo(map);
    }

    for (const day of visibleDays) {
      const color = DAY_ROUTE_COLORS[(day.dayNumber - 1) % DAY_ROUTE_COLORS.length];
      let stopIndex = 0;

      for (const act of day.activities || []) {
        if (act.latitude == null || act.longitude == null) continue;
        stopIndex += 1;
        const coord = [act.longitude, act.latitude];
        bounds.extend(coord);

        const el = document.createElement("button");
        el.type = "button";
        el.className =
          "flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow-md cursor-pointer transition-transform hover:scale-110";
        el.style.backgroundColor = color;
        el.textContent = String(stopIndex);
        el.setAttribute("aria-label", `Day ${day.dayNumber} Stop ${stopIndex}: ${act.title}`);

        const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${act.latitude},${act.longitude}`;
        const popupHtml = `
          <div style="min-width:170px;font-family:inherit;">
            <div style="font-size:11px;font-weight:600;color:${color};">Day ${day.dayNumber} • Stop ${stopIndex}</div>
            <div style="font-weight:700;margin-top:2px;">${escapeHtml(act.title)}</div>
            <div style="font-size:11px;color:#64748b;margin-top:2px;">${escapeHtml(act.locationName || "")}</div>
            ${act.startTime ? `<div style="font-size:11px;margin-top:4px;">${escapeHtml(act.startTime)} – ${escapeHtml(act.endTime || "")}</div>` : ""}
            ${act.distanceFromPrevKm ? `<div style="font-size:10px;color:#64748b;">Leg: +${Number(act.distanceFromPrevKm)} km (${Number(act.travelTimeFromPrevMin || 0)} min)</div>` : ""}
            <a href="${navUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;font-size:11px;color:#047857;font-weight:600;">Navigate →</a>
          </div>
        `;

        const marker = new Marker({ element: el })
          .setLngLat(coord)
          .setPopup(new Popup({ offset: 18 }).setHTML(popupHtml))
          .addTo(map);

        el.addEventListener("click", () => {
          if (onSelectActivity) onSelectActivity(act);
        });

        if (act.id) {
          nextMarkerLookup.set(act.id, { marker, coord });
        }
      }
    }
    markersByIdRef.current = nextMarkerLookup;

    map.on("load", () => {
      // Optional density clustering overlay when >= 10 points visible
      if (allPoints.length >= 10 && !map.getSource("trip-cluster-points")) {
        map.addSource("trip-cluster-points", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: allPoints.map((pt) => ({
              type: "Feature",
              properties: { id: pt.id, title: pt.title },
              geometry: { type: "Point", coordinates: [pt.longitude, pt.latitude] },
            })),
          },
          cluster: true,
          clusterMaxZoom: 12,
          clusterRadius: 42,
        });

        map.addLayer({
          id: "trip-clusters-bg",
          type: "circle",
          source: "trip-cluster-points",
          filter: ["has", "point_count"],
          paint: {
            "circle-color": "#047857",
            "circle-opacity": 0.22,
            "circle-radius": ["step", ["get", "point_count"], 18, 8, 24],
            "circle-stroke-width": 1.5,
            "circle-stroke-color": "#047857",
          },
        });
      }

      for (const day of visibleDays) {
        const color = DAY_ROUTE_COLORS[(day.dayNumber - 1) % DAY_ROUTE_COLORS.length];
        const fallbackCoords = (day.activities || [])
          .filter((a) => a.latitude != null && a.longitude != null)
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
            layout: { "line-join": "round", "line-cap": "round" },
            paint: {
              "line-color": color,
              "line-width": 4,
              "line-opacity": 0.85,
              ...(!day.routePolyline || day.routePolyline.isApproximate ? { "line-dasharray": [2, 2] } : {}),
            },
          });
        }
      }

      if (allPoints.length >= 2 || stayPoints.length >= 1) {
        map.fitBounds(bounds, { padding: 48, maxZoom: 14, duration: 500 });
      }
    });

    return () => {
      map.remove();
    };
  }, [destinationLat, destinationLng, destinationName, days, accommodations, selectedDayNumber, onSelectActivity]);

  // Bidirectional highlight when `selectedActivityId` updates
  useEffect(() => {
    if (!selectedActivityId || !mapRef.current) return;
    const hit = markersByIdRef.current.get(selectedActivityId);
    if (!hit) return;
    mapRef.current.easeTo({ center: hit.coord, zoom: Math.max(mapRef.current.getZoom(), 13), duration: 400 });
    if (!hit.marker.getPopup()?.isOpen()) {
      hit.marker.togglePopup();
    }
  }, [selectedActivityId]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border shadow-soft">
      <div
        ref={containerRef}
        className={`w-full ${heightClass} bg-muted`}
        aria-label="Interactive route map"
      />
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={fitAllBounds}
          className="pointer-events-auto h-8 gap-1 bg-card/95 px-2.5 text-xs shadow-sm backdrop-blur-xs"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          Fit View
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-3 py-1.5 text-[11px] text-muted-foreground">
        <span>Pins: Numbered = Day stops • H = Stay</span>
        <span>Dashed lines show approximate routes</span>
      </div>
    </div>
  );
}
