import { verifyOriginCsrf } from "@/server/security/csrf";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { slugify } from "@/lib/utils";
import { invalidateDestinationCatalogCache } from "@/lib/curated-destinations";

const destSchema = z.object({
  name: z.string().trim().min(2),
  country: z.string().trim().min(2),
  state: z.string().trim().optional(),
  city: z.string().trim().optional(),
  summary: z.string().trim().min(5),
  description: z.string().trim().min(10),
  coverImage: z.string().url(),
  latitude: z.coerce.number(),
  longitude: z.coerce.number(),
  bestSeason: z.string().trim().min(2),
  recommendedDays: z.coerce.number().int().min(1).default(4),
  avgDailyCostLow: z.coerce.number().positive(),
  avgDailyCostMid: z.coerce.number().positive(),
  avgDailyCostHigh: z.coerce.number().positive(),
  currency: z.string().default("INR"),
  categories: z.array(z.string()).default(["Culture"]),
  isIndian: z.boolean().default(false),
  isTrending: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
});

export async function POST(request) {
  try {
    verifyOriginCsrf(request);
    await requireAdmin();
    const body = await readJson(request);
    const data = destSchema.parse(body);
    const slug = `${slugify(data.name)}-${slugify(data.country)}`.slice(0, 80);

    const destination = await prisma.destination.create({
      data: {
        ...data,
        slug,
        dataSourceLabel: "Admin Curated Guide",
      },
    });
    invalidateDestinationCatalogCache();

    return apiSuccess({ destination }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    verifyOriginCsrf(request);
    await requireAdmin();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return handleApiError(new Error("id required"));

    await prisma.destination.delete({ where: { id } });
    invalidateDestinationCatalogCache();
    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
