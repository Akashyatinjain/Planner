import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbStatus = "connected";
  try {
    await prisma.user.findFirst({ select: { id: true } });
  } catch (error) {
    dbStatus = ["P2021", "P2022"].includes(error.code) ? "schema_missing" : "disconnected";
  }

  return NextResponse.json(
    {
      ok: dbStatus === "connected",
      service: "TripCraft AI",
      database: dbStatus,
      timestamp: new Date().toISOString(),
    },
    { status: dbStatus === "connected" ? 200 : 503, headers: { "Cache-Control": "no-store" } }
  );
}
