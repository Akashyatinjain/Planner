import { prisma } from "@/lib/db";

export default async function sitemap() {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const staticRoutes = [
    "",
    "/explore",
    "/features",
    "/about",
    "/contact",
    "/privacy",
    "/terms",
  ].map((path) => ({
    url: `${baseUrl}${path}`,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: path === "" ? 1.0 : 0.7,
  }));

  try {
    const destinations = await prisma.destination.findMany({
      where: { isPublished: true },
      select: { slug: true, updatedAt: true },
      take: 200,
    });
    const destRoutes = destinations.map((d) => ({
      url: `${baseUrl}/destinations/${d.slug}`,
      lastModified: d.updatedAt || new Date(),
      changeFrequency: "monthly",
      priority: 0.8,
    }));
    return [...staticRoutes, ...destRoutes];
  } catch {
    return staticRoutes;
  }
}
