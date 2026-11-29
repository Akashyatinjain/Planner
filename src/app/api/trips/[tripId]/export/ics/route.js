import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/authorization";
import { handleApiError } from "@/lib/api-response";
import { shareExportService } from "@/server/services/share-export.service";

export async function GET(_request, { params }) {
  try {
    await requireAuth();
    const { tripId } = await params;
    const result = await shareExportService.exportTrip(tripId, "ics");
    return new NextResponse(result.body, {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Content-Disposition": `attachment; filename="${result.filename}"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
