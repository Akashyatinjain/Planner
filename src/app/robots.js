export default function robots() {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/explore", "/destinations/", "/features", "/about", "/contact"],
        disallow: ["/api/", "/admin/", "/dashboard", "/trips/", "/settings", "/profile"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
