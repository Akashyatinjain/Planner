/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  output: "standalone",
  serverExternalPackages: ["ably", "bullmq", "ioredis"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "api.mapbox.com",
      },
      {
        protocol: "https",
        hostname: "thumb.wikimedia.org",
      },
      {
        protocol: "https",
        hostname: "upload.wikimedia.org",
      },
    ],
  },
  webpack(config) {
    const excludeAblyFromSwc = (rules) => {
      for (const rule of rules || []) {
        if (!rule || typeof rule !== "object") continue;
        if (Array.isArray(rule.oneOf)) excludeAblyFromSwc(rule.oneOf);
        if (Array.isArray(rule.rules)) excludeAblyFromSwc(rule.rules);

        const uses = Array.isArray(rule.use) ? rule.use : rule.use ? [rule.use] : [];
        const hasSwc = uses.some(
          (u) =>
            u &&
            typeof u === "object" &&
            typeof u.loader === "string" &&
            u.loader.includes("next-swc-loader")
        );
        if (hasSwc) {
          const prevExclude = rule.exclude;
          rule.exclude = (filePath) => {
            if (/[\\/]node_modules[\\/]ably[\\/]/.test(filePath)) {
              return true;
            }
            if (typeof prevExclude === "function") return prevExclude(filePath);
            if (prevExclude instanceof RegExp) return prevExclude.test(filePath);
            if (Array.isArray(prevExclude)) {
              return prevExclude.some((ex) =>
                ex instanceof RegExp ? ex.test(filePath) : filePath.includes(ex)
              );
            }
            return false;
          };
        }
      }
    };
    excludeAblyFromSwc(config.module.rules);
    return config;
  },
  async headers() {
    const isDev = process.env.NODE_ENV === "development";
    const isProd = process.env.NODE_ENV === "production";
    const csp = [
      "default-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://maps.googleapis.com`,
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      "img-src 'self' data: blob: https://images.unsplash.com https://res.cloudinary.com https://lh3.googleusercontent.com https://thumb.wikimedia.org https://upload.wikimedia.org https://demotiles.maplibre.org https://*.tile.openstreetmap.org https://maps.geoapify.com https://maps.googleapis.com https://maps.gstatic.com https://tiles.openfreemap.org",
      "connect-src 'self' https://demotiles.maplibre.org https://tiles.openfreemap.org https://*.ably.io wss://*.ably.io https://api.geoapify.com https://api.openrouteservice.org https://api.openweathermap.org https://maps.googleapis.com https://*.sentry.io",
      "manifest-src 'self'",
      "worker-src 'self' blob:",
      "child-src 'self' blob:",
      "object-src 'none'",
    ].join("; ");

    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
          ...(isProd
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=63072000; includeSubDomains; preload",
                },
              ]
            : []),
        ],
      },
      ...["/share/:token", "/trips/invite/:token"].map((source) => ({
        source,
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      })),
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [
          { key: "Content-Type", value: "application/manifest+json; charset=utf-8" },
          { key: "Cache-Control", value: "public, max-age=3600" },
        ],
      },
    ];
  },
};

export default nextConfig;
