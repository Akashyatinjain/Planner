"use client";

import { useEffect, useRef } from "react";
import { Map as MapLibreMap, Marker, NavigationControl, Popup } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

const DEFAULT_STYLE =
  process.env.NEXT_PUBLIC_MAPLIBRE_STYLE || "https://demotiles.maplibre.org/style.json";

export function DestinationMiniMap({ latitude, longitude, name }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || latitude === undefined || longitude === undefined) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: DEFAULT_STYLE,
      center: [longitude, latitude],
      zoom: 9,
      attributionControl: true,
    });

    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    new Marker({ color: "#047857" })
      .setLngLat([longitude, latitude])
      .setPopup(new Popup({ offset: 20 }).setHTML(`<strong>${name}</strong>`))
      .addTo(map);

    return () => {
      map.remove();
    };
  }, [latitude, longitude, name]);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div ref={containerRef} className="h-72 w-full" aria-label={`Map of ${name}`} />
    </div>
  );
}
