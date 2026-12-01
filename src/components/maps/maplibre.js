"use client";

import { setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { resolveMapStyle } from "@/config/map-style";

export const mapStyle = resolveMapStyle(process.env.NEXT_PUBLIC_MAPLIBRE_STYLE);

export function configureMapLibreWorker() {
  // Next.js emits the worker as a separate asset when referenced with a static URL.
  setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
}
