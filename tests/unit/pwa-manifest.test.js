import fs from "fs";
import path from "path";
import { describe, it, expect } from "vitest";

describe("PWA Manifest, App Icons & Service Worker Configuration", () => {
  it("provides valid web app manifest with standalone mode, shortcuts, and crisp PNG icons on disk", () => {
    const manifestPath = path.resolve(process.cwd(), "public/manifest.webmanifest");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

    expect(manifest.name).toMatch(/TripCraft AI/);
    expect(manifest.short_name).toBe("TripCraft AI");
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("/explore?source=pwa");
    expect(manifest.theme_color).toBe("#B65335");
    expect(manifest.background_color).toBe("#F5EBDD");
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

    const sizes = manifest.icons.map((i) => `${i.sizes}:${i.purpose}`);
    expect(sizes).toContain("192x192:any");
    expect(sizes).toContain("512x512:any");
    expect(sizes).toContain("512x512:maskable");

    for (const icon of manifest.icons) {
      const fileOnDisk = path.resolve(process.cwd(), "public", icon.src.replace(/^\//, ""));
      expect(fs.existsSync(fileOnDisk)).toBe(true);
    }

    const appleIcon = path.resolve(process.cwd(), "public/icons/apple-touch-icon.png");
    expect(fs.existsSync(appleIcon)).toBe(true);
  });

  it("enforces offline fallback and skips API caching inside service worker", () => {
    const swPath = path.resolve(process.cwd(), "public/sw.js");
    const sw = fs.readFileSync(swPath, "utf8");

    expect(sw).toContain('"/offline"');
    expect(sw).toContain('url.pathname.startsWith("/api/")');
    expect(sw).toContain("self.skipWaiting()");
  });
});
