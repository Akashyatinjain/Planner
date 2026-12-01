export const DEFAULT_MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";

export function resolveMapStyle(value) {
  const style = value?.trim();

  // Older .env files contain the MapLibre demo style, which lacks street detail.
  return style && style !== "https://demotiles.maplibre.org/style.json"
    ? style
    : DEFAULT_MAP_STYLE;
}
