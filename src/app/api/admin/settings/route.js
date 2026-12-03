import { verifyOriginCsrf } from "@/server/security/csrf";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";

const settingSchema = z.object({
  settings: z.record(z.any()),
});

export async function GET() {
  try {
    await requireAdmin();
    const rows = await prisma.systemSetting.findMany();
    const map = {};
    for (const r of rows) map[r.key] = r.value;
    return apiSuccess({ settings: map });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request) {
  try {
    verifyOriginCsrf(request);
    await requireAdmin();
    const body = await readJson(request);
    const { settings } = settingSchema.parse(body);

    for (const [key, value] of Object.entries(settings)) {
      await prisma.systemSetting.upsert({
        where: { key },
        update: { value },
        create: { key, value },
      });
    }

    return apiSuccess({ saved: true });
  } catch (error) {
    return handleApiError(error);
  }
}
