import Link from "next/link";
import { notFound } from "next/navigation";
import {
  MapPin,
  Calendar,
  Wallet,
  Train,
  BedDouble,
  Utensils,
  Sparkles,
  ArrowLeft,
  Info,
} from "lucide-react";
import { getDestinationBySlugSafe } from "@/lib/curated-destinations";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WishlistButton } from "@/components/explore/wishlist-button";
import { DestinationMiniMap } from "@/components/maps/destination-mini-map";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const dest = await getDestinationBySlugSafe(slug);
  if (!dest) return { title: "Destination Not Found" };
  return {
    title: `${dest.name}, ${dest.country}`,
    description: dest.summary,
  };
}

export default async function DestinationDetailsPage({ params }) {
  const { slug } = await params;
  const dest = await getDestinationBySlugSafe(slug);

  if (!dest) {
    notFound();
  }

  let initialSaved = false;
  try {
    const user = await getCurrentUser();
    if (user && !dest.id.startsWith("curated-")) {
      const existing = await prisma.wishlistItem.findUnique({
        where: {
          userId_destinationId: {
            userId: user.id,
            destinationId: dest.id,
          },
        },
      });
      initialSaved = Boolean(existing);
    }
  } catch {
    // Ignore when unauthenticated
  }

  const attractions = Array.isArray(dest.topAttractions) ? dest.topAttractions : [];
  const transport = Array.isArray(dest.transportOptions) ? dest.transportOptions : [];
  const accommodations = Array.isArray(dest.accommodationTips) ? dest.accommodationTips : [];
  const foods = Array.isArray(dest.localFood) ? dest.localFood : [];

  return (
    <div className="pb-16">
      {/* Responsive Hero Banner — min-h ensures long titles/buttons never clip on 320px phones */}
      <div className="relative min-h-[21rem] w-full overflow-hidden bg-slate-900 sm:min-h-[25rem]">
        <img
          src={dest.coverImage}
          alt={dest.name}
          className="absolute inset-0 h-full w-full object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-slate-950/25" />
        <div className="container relative z-10 flex min-h-[21rem] flex-col justify-between gap-6 py-6 text-white sm:min-h-[25rem]">
          <Link
            href="/explore"
            className="inline-flex min-h-[36px] w-fit items-center gap-1.5 rounded-full bg-slate-950/65 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-xs hover:bg-slate-950/85"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Explore
          </Link>
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-primary text-white">{dest.country}</Badge>
                {dest.state && (
                  <Badge variant="outline" className="border-white/30 text-white">
                    {dest.state}
                  </Badge>
                )}
                <Badge variant="outline" className="border-white/30 text-slate-200">
                  <Info className="h-3 w-3" />
                  {dest.dataSourceLabel || "Curated Guide"}
                </Badge>
              </div>
              <h1 className="mt-2 font-display text-3xl font-bold sm:text-5xl">{dest.name}</h1>
              <p className="mt-1.5 max-w-2xl text-sm text-slate-200 sm:text-base">{dest.summary}</p>
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <WishlistButton destinationId={dest.id} initialSaved={initialSaved} />
              <Button asChild size="default" className="gap-2">
                <Link href={`/trips/new?destination=${encodeURIComponent(`${dest.name}, ${dest.country}`)}`}>
                  <Sparkles className="h-4 w-4" />
                  Plan a Trip Here
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mt-8 grid gap-8 sm:mt-10 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          <section className="space-y-3">
            <h2 className="font-display text-2xl font-bold">Overview</h2>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              {dest.description}
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {(dest.categories || []).map((c) => (
                <Badge key={c}>{c}</Badge>
              ))}
              {(dest.tags || []).map((t) => (
                <Badge key={t} variant="outline">
                  {t}
                </Badge>
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold">Top Attractions</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {attractions.map((attr) => (
                <Card key={attr.name}>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base">{attr.name}</CardTitle>
                      {attr.category && <Badge variant="muted">{attr.category}</Badge>}
                    </div>
                  </CardHeader>
                  <CardContent className="text-sm text-muted-foreground">
                    {attr.description}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <div className="grid gap-5 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Train className="h-4 w-4 text-primary" />
                  Getting Around
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {transport.map((t) => (
                  <div key={t.mode}>
                    <div className="font-medium text-foreground">{t.mode}</div>
                    <p className="text-xs text-muted-foreground">{t.note}</p>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BedDouble className="h-4 w-4 text-secondary" />
                  Where to Stay
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {accommodations.map((a) => (
                  <div key={a.tier}>
                    <div className="font-medium text-foreground">{a.tier}</div>
                    <p className="text-xs text-muted-foreground">{a.note}</p>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Utensils className="h-4 w-4 text-amber-500" />
                  Local Food
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {foods.map((f) => (
                  <div key={f.name}>
                    <div className="font-medium text-foreground">{f.name}</div>
                    <p className="text-xs text-muted-foreground">{f.note}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Planning Snapshot</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <Calendar className="mt-0.5 h-4 w-4 text-primary" />
                <div>
                  <div className="font-medium">Best Time to Visit</div>
                  <div className="text-muted-foreground">{dest.bestSeason}</div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 text-primary" />
                <div>
                  <div className="font-medium">Recommended Duration</div>
                  <div className="text-muted-foreground">{dest.recommendedDays} days</div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Wallet className="mt-0.5 h-4 w-4 text-primary" />
                <div className="w-full">
                  <div className="font-medium">Estimated Daily Expenses</div>
                  <div className="mt-2 space-y-1.5 rounded-xl bg-muted/60 p-3 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span>Budget style</span>
                      <strong>{formatMoney(dest.avgDailyCostLow, dest.currency)}/day</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Standard style</span>
                      <strong>{formatMoney(dest.avgDailyCostMid, dest.currency)}/day</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Luxury style</span>
                      <strong>{formatMoney(dest.avgDailyCostHigh, dest.currency)}/day</strong>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-2">
            <h3 className="font-display text-base font-semibold">Interactive Location Map</h3>
            <DestinationMiniMap
              latitude={dest.latitude}
              longitude={dest.longitude}
              name={`${dest.name}, ${dest.country}`}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
