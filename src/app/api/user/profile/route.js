import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  bio: z.string().trim().max(500).nullable().optional(),
  homeCity: z.string().trim().max(120).nullable().optional(),
  image: z.string().url().nullable().optional(),
  preferredCurrency: z.string().min(3).max(5).optional(),
  preferredLanguage: z.string().min(2).max(10).optional(),
  defaultBudget: z.union([z.number().nonnegative(), z.string(), z.null()]).optional(),
  travelInterests: z.array(z.string()).max(20).optional(),
  preferredTransport: z.array(z.string()).max(12).optional(),
  dietaryPreferences: z.array(z.string()).max(12).optional(),
  accommodationPrefs: z.array(z.string()).max(12).optional(),
  notificationPrefs: z
    .object({
      emailInvitations: z.boolean().optional(),
      emailItineraryUpdates: z.boolean().optional(),
      emailBudgetWarnings: z.boolean().optional(),
      inAppAll: z.boolean().optional(),
    })
    .optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    return apiSuccess({ user });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const user = await requireAuth();
    const body = await readJson(request);
    const parsed = profileUpdateSchema.parse(body);

    const updateData = { ...parsed };
    if (parsed.defaultBudget !== undefined) {
      updateData.defaultBudget =
        parsed.defaultBudget === null || parsed.defaultBudget === ""
          ? null
          : Number(parsed.defaultBudget);
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        bio: true,
        homeCity: true,
        role: true,
        preferredCurrency: true,
        preferredLanguage: true,
        defaultBudget: true,
        travelInterests: true,
        preferredTransport: true,
        dietaryPreferences: true,
        accommodationPrefs: true,
        notificationPrefs: true,
      },
    });

    return apiSuccess({ user: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    const user = await requireAuth();
    const body = await readJson(request, { optional: true });
    if (body?.confirmation !== "DELETE") {
      return apiError('Please type "DELETE" to confirm account deletion.', 400);
    }

    await prisma.user.delete({
      where: { id: user.id },
    });

    return apiSuccess({ message: "Account and associated personal records deleted." });
  } catch (error) {
    return handleApiError(error);
  }
}
