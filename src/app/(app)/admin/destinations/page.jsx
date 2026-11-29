import { prisma } from "@/lib/db";
import { AdminDestinationsClient } from "@/components/admin/admin-destinations-client";

export const metadata = {
  title: "Admin — Destinations",
};

export default async function AdminDestinationsPage() {
  const destinations = await prisma.destination.findMany({
    orderBy: { popularityScore: "desc" },
  });

  return (
    <AdminDestinationsClient
      initialDestinations={destinations.map((d) => ({
        ...d,
        avgDailyCostLow: Number(d.avgDailyCostLow),
        avgDailyCostMid: Number(d.avgDailyCostMid),
        avgDailyCostHigh: Number(d.avgDailyCostHigh),
      }))}
    />
  );
}
