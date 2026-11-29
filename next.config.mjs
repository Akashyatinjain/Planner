/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  output: "standalone",
  serverExternalPackages: ["ably"],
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
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
