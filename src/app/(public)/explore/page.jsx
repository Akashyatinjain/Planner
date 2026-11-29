import { getDestinationsSafe } from "@/lib/curated-destinations";
import { scoreDestinations } from "@/lib/recommendations";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ExploreClient } from "@/components/explore/explore-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Explore Destinations",
  description:
    "Discover trending Indian and international destinations with personalized weighted recommendations and daily budget estimates.",
};

export default async function ExplorePage({ searchParams }) {
  const sp = await searchParams;
  const destinations = await getDestinationsSafe();
  let userContext = {};
  let savedIds = [];

  try {
    const user = await getCurrentUser();
    if (user) {
      const wishlist = await prisma.wishlistItem.findMany({
        where: { userId: user.id },
        select: { destinationId: true },
      });
      savedIds = wishlist.map((w) => w.destinationId);
      userContext = {
        interests: user.travelInterests || [],
        dailyBudget: user.defaultBudget ? Number(user.defaultBudget) / 4 : null,
        wishlistDestinationIds: savedIds,
      };
    }
  } catch {
    // Public browsing without user DB session
  }

  const scored = scoreDestinations(destinations, userContext);

  return (
    <div className="container py-10 sm:py-14">
      <div className="mb-8 max-w-2xl space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Destination Discovery
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Explore Destinations
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Ranked using our weighted recommendation engine across your travel interests, seasonal
          timing, and daily budget range.
        </p>
      </div>

      <ExploreClient
        initialDestinations={scored}
        initialSavedIds={savedIds}
        initialCategory={sp?.category || ""}
      />
    </div>
  );
}
