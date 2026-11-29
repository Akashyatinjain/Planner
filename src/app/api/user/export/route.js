import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/authorization";
import { userService } from "@/server/services/user.service";
import { enforceRateLimit } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/api-response";

export async function GET() {
  try {
    const authUser = await requireAuth();
    await enforceRateLimit(`user-export:${authUser.id}`, 5, 300);
    const payload = await userService.exportPersonalData(authUser.id);
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="tripcraft-personal-data.json"',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
