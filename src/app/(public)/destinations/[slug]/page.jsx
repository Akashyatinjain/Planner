import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Calendar,
  Compass,
  Info,
  Landmark,
  Lightbulb,
  MapPin,
  Mountain,
  Plane,
  Sparkles,
  Train,
  Users,
  Utensils,
  Wallet,
} from "lucide-react";
import {
  getDestinationBySlugSafe,
  getNearbyDestinationsSafe,
} from "@/lib/curated-destinations";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getRegionalTheme } from "@/config/regional-themes";
import { DestinationThemeProvider } from "@/components/heritage/destination-theme-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WishlistButton } from "@/components/explore/wishlist-button";
import { DestinationSafeImage } from "@/components/explore/destination-hero-image";
import { DestinationMiniMap } from "@/components/maps/destination-mini-map";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const dest = await getDestinationBySlugSafe(slug);
  if (!dest) return { title: "Destination Not Found" };
  return {
    title: `${dest.name}, ${dest.state || dest.country} — Travel Guide`,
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
    if (user && dest.id && !String(dest.id).startsWith("curated-")) {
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
    // Public browsing without authenticated DB session
  }

  const nearbyCards = await getNearbyDestinationsSafe(dest, 4);
  const attractions = Array.isArray(dest.topAttractions) ? dest.topAttractions : [];
  const transport = Array.isArray(dest.transportOptions) ? dest.transportOptions : [];
  const accommodations = Array.isArray(dest.accommodationTips) ? dest.accommodationTips : [];
  const foods = Array.isArray(dest.localFood) ? dest.localFood : [];
  const cultural = Array.isArray(dest.culturalExperiences) ? dest.culturalExperiences : [];
  const adventures = Array.isArray(dest.adventureActivities) ? dest.adventureActivities : [];
  const itinerary = Array.isArray(dest.suggestedItinerary) ? dest.suggestedItinerary : [];
  const tips = Array.isArray(dest.travelTips) ? dest.travelTips : [];
  const gallery = Array.isArray(dest.galleryImages)
    ? dest.galleryImages.filter((u) => u && u !== dest.coverImage).slice(0, 3)
    : [];

  const regionTheme = getRegionalTheme(`${dest.name} ${dest.state || ""}`);
  const estimatedTotalBudget = Math.max(
    3000,
    Math.round(Number(dest.avgDailyCostMid || 3800) * Math.max(2, Number(dest.recommendedDays || 3)))
  );
  const startPlanningHref = `/trips/new?destination=${encodeURIComponent(`${dest.name}, ${dest.state || dest.country}`)}&days=${dest.recommendedDays || 3}&budget=${estimatedTotalBudget}`;

  return (
    <DestinationThemeProvider regionKey={regionTheme.key}>
      <div className="pb-16">
        {/* Full-Width Cultural Story Hero Banner */}
        <div className="relative min-h-[24rem] w-full overflow-hidden border-b border-border bg-[#293B59] sm:min-h-[28rem]">
          <DestinationSafeImage
            src={dest.coverImage}
            fallbackSrc={dest.fallbackImage || regionTheme.illustration}
            alt={`${dest.name}, ${dest.state || dest.country} landmark vista`}
            className="absolute inset-0 h-full w-full object-cover opacity-85"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#181B18]/94 via-[#29241F]/55 to-[#29241F]/30"
            aria-hidden="true"
          />
          <div className="container relative z-10 flex min-h-[24rem] flex-col justify-between gap-6 py-6 text-[#FFF9EF] sm:min-h-[28rem]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/explore"
                className="inline-flex min-h-[36px] w-fit items-center gap-1.5 rounded-full border border-[#F5EBDD]/25 bg-[#29241F]/65 px-3.5 py-1.5 text-xs font-medium text-[#FFF9EF] backdrop-blur-xs hover:bg-[#29241F]/85"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Explore India
              </Link>
              {dest.region && (
                <Link
                  href={`/explore?region=${encodeURIComponent(dest.region)}`}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#C69B50]/45 bg-[#29241F]/65 px-3 py-1 text-xs font-medium text-[#F5EBDD] backdrop-blur-xs hover:bg-[#29241F]/85"
                >
                  <Compass className="h-3 w-3 text-[#C69B50]" />
                  More in {dest.region} India
                </Link>
              )}
            </div>

            <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
              <div className="max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-primary text-primary-foreground">{dest.country}</Badge>
                  {dest.state && (
                    <Badge variant="outline" className="border-[#F5EBDD]/35 text-[#FFF9EF]">
                      {dest.state}
                    </Badge>
                  )}
                  {dest.region && (
                    <Badge variant="outline" className="border-[#C69B50]/50 text-[#F5EBDD]">
                      {dest.region} India
                    </Badge>
                  )}
                  {dest.isHiddenGem && (
                    <Badge variant="accent">Hidden Gem</Badge>
                  )}
                </div>
                <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-[#D6AD6B]">
                  {dest.regionSubtitle || regionTheme.tagline}
                </p>
                <h1 className="mt-1 font-editorial text-4xl font-bold sm:text-5xl">
                  {dest.name}
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-[#F5EBDD]/90 sm:text-base">
                  {dest.summary}
                </p>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:shrink-0">
                <WishlistButton destinationId={dest.id} initialSaved={initialSaved} />
                <Button asChild size="default" className="gap-2">
                  <Link href={startPlanningHref}>
                    <Sparkles className="h-4 w-4" />
                    Start Planning
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Main Content + Ledger Sidebar */}
        <div className="container mt-8 grid gap-8 sm:mt-10 lg:grid-cols-3">
          <div className="min-w-0 space-y-8 lg:col-span-2">
            {/* Gallery Strip (Verified Multi-Angle Landmark Imagery) */}
            {gallery.length > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {gallery.map((photoUrl, idx) => (
                  <div
                    key={photoUrl}
                    className="relative aspect-[16/10] overflow-hidden rounded-xl border border-border bg-muted shadow-soft"
                  >
                    <DestinationSafeImage
                      src={photoUrl}
                      fallbackSrc={dest.fallbackImage || regionTheme.illustration}
                      alt={`${dest.name} view ${idx + 2}`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Overview & Atmosphere */}
            <section className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-soft sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-hindi text-xs text-primary">परिचय · Regional Story</p>
                  <h2 className="font-editorial text-2xl font-bold">Overview &amp; Atmosphere</h2>
                </div>
                {Array.isArray(dest.travellerTypes) && dest.travellerTypes.length > 0 && (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Users className="h-3.5 w-3.5 text-primary" />
                    <span>Ideal for: {dest.travellerTypes.join(", ")}</span>
                  </div>
                )}
              </div>

              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                {dest.description}
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {(dest.categories || []).map((c) => (
                  <Link key={c} href={`/explore?category=${encodeURIComponent(c)}`}>
                    <Badge className="cursor-pointer hover:opacity-90">{c}</Badge>
                  </Link>
                ))}
                {(dest.tags || []).map((t) => (
                  <Badge key={t} variant="outline">
                    {t}
                  </Badge>
                ))}
              </div>
            </section>

            {/* Permit Advisory Banner when applicable */}
            {dest.permitRequirements && (
              <section className="flex items-start gap-3.5 rounded-xl border border-accent/60 bg-accent/12 p-5 shadow-soft">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div className="space-y-1">
                  <h2 className="font-editorial text-lg font-bold text-foreground">
                    Permit &amp; Protected Entry Requirements
                  </h2>
                  <p className="text-sm leading-relaxed text-foreground/90">
                    {dest.permitRequirements}
                  </p>
                </div>
              </section>
            )}

            {/* Top Places to Visit */}
            {attractions.length > 0 && (
              <section className="space-y-4">
                <div>
                  <p className="font-hindi text-xs text-primary">प्रमुख दर्शनीय स्थल</p>
                  <h2 className="font-editorial text-2xl font-bold">Top Places to Visit</h2>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {attractions.map((attr) => (
                    <Card key={attr.name}>
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle className="font-editorial text-lg font-bold">
                            {attr.name}
                          </CardTitle>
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
            )}

            {/* Suggested Day-Wise Itinerary */}
            {itinerary.length > 0 && (
              <section className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-soft sm:p-6">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-hindi text-xs text-primary">दिनवार यात्रा कार्यक्रम</p>
                    <h2 className="font-editorial text-2xl font-bold">
                      Suggested {itinerary.length}-Day Itinerary
                    </h2>
                  </div>
                  <Button asChild size="sm" variant="outline" className="w-fit gap-1.5">
                    <Link href={startPlanningHref}>
                      Customize in AI Planner
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>

                <div className="space-y-3">
                  {itinerary.map((step) => (
                    <div
                      key={`day-${step.day}`}
                      className="rounded-xl border border-border/80 bg-background/60 p-4"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 items-center rounded-full bg-primary px-2.5 text-xs font-bold text-primary-foreground">
                          Day {step.day}
                        </span>
                        <h3 className="font-editorial text-base font-bold text-foreground">
                          {step.title}
                        </h3>
                      </div>
                      <ul className="mt-2.5 space-y-1.5 pl-1 text-sm text-muted-foreground">
                        {(step.activities || []).map((act, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70" />
                            <span>{act}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Cultural Experiences & Adventure Things to Do */}
            {(cultural.length > 0 || adventures.length > 0) && (
              <div className="grid gap-5 md:grid-cols-2">
                {cultural.length > 0 && (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="flex items-center gap-2 font-editorial text-xl">
                        <Landmark className="h-4 w-4 text-primary" />
                        Cultural Experiences
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2 text-sm text-muted-foreground">
                        {cultural.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-secondary" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}

                {adventures.length > 0 && (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="flex items-center gap-2 font-editorial text-xl">
                        <Mountain className="h-4 w-4 text-secondary" />
                        Things to Do &amp; Activities
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2 text-sm text-muted-foreground">
                        {adventures.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {/* How to Reach, Where to Stay & Famous Local Food */}
            <div className="grid gap-5 md:grid-cols-3">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Train className="h-4 w-4 text-primary" />
                    How to Reach
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {dest.nearestAirport && (
                    <div>
                      <div className="flex items-center gap-1.5 font-semibold text-foreground">
                        <Plane className="h-3.5 w-3.5 text-primary" />
                        Nearest Airport
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{dest.nearestAirport}</p>
                    </div>
                  )}
                  {dest.nearestRailway && (
                    <div>
                      <div className="flex items-center gap-1.5 font-semibold text-foreground">
                        <Train className="h-3.5 w-3.5 text-secondary" />
                        Nearest Railway
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{dest.nearestRailway}</p>
                    </div>
                  )}
                  {transport.filter((t) => t.mode !== "Flight" && t.mode !== "Train").map((t) => (
                    <div key={t.mode}>
                      <div className="font-semibold text-foreground">{t.mode}</div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{t.note}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <BedDouble className="h-4 w-4 text-secondary" />
                    Stays &amp; Comfort
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {accommodations.map((a) => (
                    <div key={a.tier}>
                      <div className="font-semibold text-foreground">{a.tier}</div>
                      <p className="text-xs text-muted-foreground">{a.note}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Utensils className="h-4 w-4 text-accent" />
                    Famous Local Food
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {foods.map((f) => (
                    <div key={f.name}>
                      <div className="font-semibold text-foreground">{f.name}</div>
                      <p className="text-xs text-muted-foreground">{f.note}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Practical Travel Tips */}
            {tips.length > 0 && (
              <section className="rounded-xl border border-border bg-card p-5 shadow-soft sm:p-6">
                <h2 className="flex items-center gap-2 font-editorial text-xl font-bold">
                  <Lightbulb className="h-5 w-5 text-primary" />
                  Practical Travel Tips
                </h2>
                <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {tips.map((tip, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg border border-border/70 bg-background/60 p-3 text-sm text-muted-foreground"
                    >
                      {tip}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Dynamic Nearby Destinations Cards */}
            {nearbyCards.length > 0 && (
              <section className="space-y-4 border-t border-border pt-6">
                <div>
                  <p className="font-hindi text-xs text-primary">आस-पास के गंतव्य</p>
                  <h2 className="flex items-center gap-2 font-editorial text-2xl font-bold">
                    <Compass className="h-5 w-5 text-primary" />
                    Nearby Destinations to Pair
                  </h2>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {nearbyCards.map((place) => (
                    <Link
                      key={place.slug}
                      href={`/destinations/${place.slug}`}
                      className="group flex items-center gap-3.5 rounded-xl border border-border bg-card p-3 shadow-soft transition-all hover:border-primary/50 hover:shadow-elevated"
                    >
                      <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-muted">
                        <DestinationSafeImage
                          src={place.coverImage}
                          fallbackSrc={place.fallbackImage || regionTheme.illustration}
                          alt={place.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="truncate font-editorial text-lg font-bold group-hover:text-primary">
                            {place.name}
                          </h3>
                          {place.distanceKm > 0 && (
                            <Badge variant="muted" className="shrink-0 text-[10px] tabular-nums">
                              ~{place.distanceKm} km
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">{place.state}</p>
                        <p className="mt-1 line-clamp-1 text-xs text-muted-foreground/90">
                          {place.recommendedDays}d · {formatMoney(place.avgDailyCostLow, place.currency)}/day+
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Sticky Planning Ledger & Interactive Coordinates Sidebar */}
          <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Planning Ledger (Estimated)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="flex items-start gap-3">
                  <Calendar className="mt-0.5 h-4 w-4 text-primary" />
                  <div className="w-full">
                    <div className="font-semibold">Best Time to Visit</div>
                    <div className="text-muted-foreground">{dest.bestSeason}</div>
                    {Array.isArray(dest.bestMonths) && dest.bestMonths.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {dest.bestMonths.map((month) => (
                          <span
                            key={month}
                            className="rounded-md border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                          >
                            {month.slice(0, 3)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 text-primary" />
                  <div>
                    <div className="font-semibold">Recommended Pace</div>
                    <div className="text-muted-foreground">{dest.recommendedDays} days</div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Wallet className="mt-0.5 h-4 w-4 text-primary" />
                  <div className="w-full">
                    <div className="font-semibold">Estimated Daily Costs</div>
                    <div className="mt-2 space-y-1.5 rounded-xl border border-border bg-muted/45 p-3 text-xs tabular-nums">
                      <div className="flex justify-between">
                        <span>Backpacker / Budget</span>
                        <strong>{formatMoney(dest.avgDailyCostLow, dest.currency)}/day</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Classic Standard</span>
                        <strong>{formatMoney(dest.avgDailyCostMid, dest.currency)}/day</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Heritage Luxury</span>
                        <strong>{formatMoney(dest.avgDailyCostHigh, dest.currency)}/day</strong>
                      </div>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Info className="h-3 w-3 shrink-0" />
                      Indicative ranges—excluding inter-city airfare or seasonal peaks.
                    </p>
                  </div>
                </div>

                <Button asChild className="w-full gap-2">
                  <Link href={startPlanningHref}>
                    <Sparkles className="h-4 w-4" />
                    Start Planning {dest.name} Trip
                  </Link>
                </Button>
              </CardContent>
            </Card>

            <div className="space-y-2">
              <h3 className="font-editorial text-lg font-bold">Interactive Map Location</h3>
              <DestinationMiniMap
                latitude={dest.latitude}
                longitude={dest.longitude}
                name={`${dest.name}, ${dest.state || dest.country}`}
              />
            </div>
          </aside>
        </div>
      </div>
    </DestinationThemeProvider>
  );
}
