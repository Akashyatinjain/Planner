import { verifyOriginCsrf } from "@/server/security/csrf";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/authorization";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";

const patchUserSchema = z.object({
  role: z.enum(["USER", "ADMIN"]).optional(),
  isDisabled: z.boolean().optional(),
});

export async function PATCH(request, { params }) {
  try {
    verifyOriginCsrf(request);
    const admin = await requireAdmin();
    const { userId } = await params;
    const body = await readJson(request);
    const parsed = patchUserSchema.parse(body);

    if (userId === admin.id && parsed.isDisabled) {
      return apiError("You cannot disable your own administrator account.", 400);
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: parsed,
      select: { id: true, name: true, email: true, role: true, isDisabled: true },
    });

    return apiSuccess({ user: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
