import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { WishlistClient } from "@/components/wishlist/wishlist-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Wishlist",
};

export default async function WishlistPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const items = await prisma.wishlistItem.findMany({
    where: { userId: user.id },
    include: { destination: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <WishlistClient
      initialItems={items.map((i) => ({
        ...i,
        destination: {
          ...i.destination,
          avgDailyCostLow: Number(i.destination.avgDailyCostLow),
          avgDailyCostMid: Number(i.destination.avgDailyCostMid),
          avgDailyCostHigh: Number(i.destination.avgDailyCostHigh),
        },
      }))}
    />
  );
}
