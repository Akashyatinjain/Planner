import { verifyOriginCsrf } from "@/server/security/csrf";
import { z } from "zod";
import { requireAuth } from "@/lib/authorization";
import { apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { assistantService } from "@/server/services/assistant.service";

const legacyApplySchema = z.object({
  messageId: z.string().min(1),
  decision: z.enum(["CONFIRM", "DISMISS"]),
});

export async function POST(request) {
  try {
    verifyOriginCsrf(request);
    const user = await requireAuth();
    const { messageId, decision } = legacyApplySchema.parse(await readJson(request));
    const result = await assistantService.applyProposal({
      user,
      messageId,
      rawInput: { decision },
    });
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
