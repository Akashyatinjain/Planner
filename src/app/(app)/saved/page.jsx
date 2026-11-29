import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { WishlistClient } from "@/components/wishlist/wishlist-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Saved Places",
};

export default async function SavedPlacesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [wishlistItems, savedPlaces] = await Promise.all([
    prisma.wishlistItem.findMany({
      where: { userId: user.id },
      include: { destination: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.savedPlace.findMany({
      where: { userId: user.id, destinationId: { not: null } },
      include: { destination: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const seenDestIds = new Set();
  const merged = [];
  for (const item of [...wishlistItems, ...savedPlaces]) {
    if (!item.destination || seenDestIds.has(item.destination.id)) continue;
    seenDestIds.add(item.destination.id);
    merged.push({
      ...item,
      destination: {
        ...item.destination,
        avgDailyCostLow: Number(item.destination.avgDailyCostLow),
        avgDailyCostMid: Number(item.destination.avgDailyCostMid),
        avgDailyCostHigh: Number(item.destination.avgDailyCostHigh),
      },
    });
  }

  return <WishlistClient initialItems={merged} />;
}
