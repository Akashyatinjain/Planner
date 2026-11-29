import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/authorization";
import { handleV1ApiError, resolveRequestId } from "@/lib/response";
import { shareExportService } from "@/server/services/share-export.service";

export async function GET(request, { params }) {
  const requestId = resolveRequestId(request);
  try {
    await requireAuth();
    const { tripId } = await params;
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") || "json";

    const result = await shareExportService.exportTrip(tripId, format);
    return new NextResponse(result.body, {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "X-Request-Id": requestId,
      },
    });
  } catch (error) {
    return handleV1ApiError(error, { requestId, route: "GET /api/v1/trips/[tripId]/export" });
  }
}
