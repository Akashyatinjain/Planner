"use client";

import { apiAction } from "@/lib/api-action";
import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Compass, Heart, MapPin, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";
import { formatMoney } from "@/lib/money";

export function WishlistClient({ initialItems }) {
  const [items, setItems] = useState(initialItems);
  const [category, setCategory] = useState("ALL");

  const categories = useMemo(
    () => ["ALL", ...Array.from(new Set(items.map((i) => i.category)))],
    [items]
  );

  const visible = useMemo(
    () => (category === "ALL" ? items : items.filter((i) => i.category === category)),
    [items, category]
  );

  async function removeItem(destinationId) {
    const result = await apiAction(`/api/wishlist?destinationId=${encodeURIComponent(destinationId)}`, {
      method: "DELETE",
    });
    if (result) {
      setItems((prev) => prev.filter((i) => i.destinationId !== destinationId));
      toast.success("Removed from wishlist.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-hindi text-xs text-primary">स्मृति संग्रह · Postcard Collection</p>
          <h1 className="font-editorial text-2xl font-bold sm:text-3xl">Saved Postcards</h1>
          <p className="text-sm text-muted-foreground">
            Keep cherished Indian &amp; global regions pinned here and turn any postcard into a journey.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/explore">Explore India</Link>
        </Button>
      </div>

      {categories.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <Button
              key={cat}
              size="sm"
              variant={category === cat ? "default" : "outline"}
              onClick={() => setCategory(cat)}
            >
              {cat === "ALL" ? "All Saved" : cat}
            </Button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <EmptyState
          withIllustration
          title="Your postcard box is open"
          description="Save destinations from Explore India to collect future journeys and compare daily ₹ budgets."
          action={
            <Button asChild className="gap-1.5">
              <Link href="/explore">
                <Compass className="h-4 w-4" />
                Explore Destinations
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((item) => (
            <Card key={item.id} className="overflow-hidden flex flex-col">
              <Link
                href={`/destinations/${item.destination.slug}`}
                className="relative aspect-[16/10] bg-muted"
              >
                <img
                  src={item.destination.coverImage}
                  alt={item.destination.name}
                  className="h-full w-full object-cover"
                />
                <Badge className="absolute left-3 top-3 bg-slate-950/75 text-white">
                  {item.category}
                </Badge>
              </Link>
              <CardContent className="flex flex-1 flex-col justify-between space-y-4 p-4">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/destinations/${item.destination.slug}`}
                      className="font-display text-lg font-semibold hover:text-primary"
                    >
                      {item.destination.name}
                    </Link>
                    <span className="text-xs font-semibold text-primary">
                      {formatMoney(item.destination.avgDailyCostMid, item.destination.currency)}/day
                    </span>
                  </div>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5" />
                    {item.destination.country} • Best: {item.destination.bestSeason}
                  </p>
                  {item.notes && <p className="text-xs text-muted-foreground">{item.notes}</p>}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                  <Button asChild size="sm" className="flex-1 gap-1.5">
                    <Link
                      href={`/trips/new?destination=${encodeURIComponent(`${item.destination.name}, ${item.destination.country}`)}`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Plan a Trip
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => removeItem(item.destinationId)}
                    className="text-destructive"
                    aria-label="Remove from wishlist"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
