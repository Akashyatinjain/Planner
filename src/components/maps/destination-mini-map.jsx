"use client";

import { useEffect, useRef } from "react";
import { Map as MapLibreMap, Marker, NavigationControl, Popup } from "maplibre-gl";
import { configureMapLibreWorker, mapStyle } from "./maplibre";

export function DestinationMiniMap({ latitude, longitude, name }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return;

    configureMapLibreWorker();
    const map = new MapLibreMap({
      container: containerRef.current,
      style: mapStyle,
      center: [longitude, latitude],
      zoom: 9,
      attributionControl: true,
    });

    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    const label = document.createElement("strong");
    label.textContent = name;
    new Marker({ color: "#047857" })
      .setLngLat([longitude, latitude])
      .setPopup(new Popup({ offset: 20 }).setDOMContent(label))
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
