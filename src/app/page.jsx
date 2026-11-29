import Link from "next/link";
import {
  ArrowRight,
  Compass,
  Route,
  Wallet,
  Users,
  Sparkles,
  CalendarCheck,
  ShieldCheck,
  MapPin,
  Receipt,
  CheckCircle2,
} from "lucide-react";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { PublicFooter } from "@/components/layout/public-footer";
import { HeroTripPlanner } from "@/components/landing/hero-trip-planner";
import { ItineraryDemo } from "@/components/landing/itinerary-demo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { getDestinationsSafe } from "@/lib/curated-destinations";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Capture your trip constraints",
    description:
      "Set starting city, destination coordinates, dates, traveller count, pace, dietary needs, and total or per-person budget in the 8-step wizard.",
  },
  {
    step: "02",
    title: "Ground in real place & weather data",
    description:
      "Fetch verified places via Geoapify and forecasts via OpenWeather, then generate a structured itinerary via Gemini or OpenAI with Zod validation.",
  },
  {
    step: "03",
    title: "Optimize routes collaboratively",
    description:
      "Run Nearest-Neighbor + 2-opt route optimization to trim travel time, drag-and-drop stops, lock must-dos, and vote with friends live.",
  },
  {
    step: "04",
    title: "Track expenses & settle splits",
    description:
      "Log receipts across currencies, monitor category budgets with decimal precision, and compute minimal group settlement transfers.",
  },
];

const FAQS = [
  {
    q: "How does TripCraft AI prevent invented hotel prices or opening hours?",
    a: "Every generated activity carries an explicit verification status (Verified, Estimated, or Unavailable) and source basis. TripCraft AI grounds destinations using Geoapify and OpenWeather rather than presenting unverified AI estimates as live ticket bookings.",
  },
  {
    q: "Which AI models power itinerary generation and the travel assistant?",
    a: "The AI service layer is provider-agnostic and supports both Google Gemini and OpenAI via server-side environment configuration, with strict Zod validation before any itinerary data is saved.",
  },
  {
    q: "Can friends collaborate on the same itinerary and split shared bills?",
    a: "Yes. Owners can invite editors or viewers via expiring links or email, edit activities concurrently with real-time Ably sync, vote on places, and split expenses equally, by exact amount, percentage, or shares.",
  },
  {
    q: "How does route optimization work?",
    a: "TripCraft AI computes travel distance and duration matrices via OpenRouteService (with a clearly labelled Haversine fallback when offline), builds an initial tour via Nearest Neighbor, and refines it with 2-opt while respecting locked activities and time windows.",
  },
  {
    q: "Can I export my itinerary or personal data?",
    a: "You can download itineraries as PDF or calendar (.ics) files, share revocable read-only itinerary links, export trip expenses as CSV/PDF, and export your full account archive as JSON.",
  },
];

const SPOTLIGHTS = [
  {
    title: "Himalayan Mountain Passes",
    region: "Manali • Rishikesh",
    note: "Cedar forest trails, alpine passes, and crisp autumn visibility.",
    image:
      "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=900&q=80",
    href: "/explore?category=Mountains",
  },
  {
    title: "Heritage Cities & Palaces",
    region: "Jaipur • Udaipur",
    note: "Sandstone forts, lakeside havelis, and vibrant artisan bazaars.",
    image:
      "https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=900&q=80",
    href: "/explore?category=History",
  },
  {
    title: "Cultural Rail Journeys",
    region: "Kyoto • Lisbon",
    note: "Walkable historic quarters, temple trails, and culinary markets.",
    image:
      "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=900&q=80",
    href: "/explore?category=Culture",
  },
  {
    title: "Coastal & Island Escapes",
    region: "Goa • Bali",
    note: "Quiet coves, spice estates, and relaxed golden-hour itineraries.",
    image:
      "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=900&q=80",
    href: "/explore?category=Beaches",
  },
];

export default async function LandingPage() {
  const allDestinations = await getDestinationsSafe();
  const popularDestinations = allDestinations.slice(0, 6);

  return (
    <div className="flex min-h-screen flex-col">
      <PublicNavbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-border bg-slate-950">
          <img
            src="https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1800&q=80"
            alt="Mountain ridges under morning sunlight"
            className="absolute inset-0 h-full w-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-slate-950/95 via-slate-950/70 to-emerald-950/45" />

          <div className="container relative z-10 py-12 sm:py-20 lg:py-24">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
              <div className="space-y-5 text-white lg:col-span-8">
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-950/70 px-3.5 py-1 text-xs font-medium text-emerald-200 backdrop-blur-xs">
                  <Compass className="h-3.5 w-3.5 text-emerald-400" />
                  Dream. Plan. Explore.
                </div>
                <h1 className="font-display text-[clamp(2.1rem,5vw,3.9rem)] font-bold leading-[1.08] tracking-tight">
                  Your Next Adventure Starts Here.
                </h1>
                <p className="max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-lg">
                  Plan smarter, travel better. Create personalized AI-powered itineraries, manage
                  your budget and explore the world with confidence.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-emerald-100 lg:col-span-4 lg:justify-end">
                {["Geoapify Grounded", "2-Opt Routes", "Decimal Budgets", "Ably Live Sync"].map(
                  (pill) => (
                    <span
                      key={pill}
                      className="rounded-full border border-white/15 bg-white/10 px-3 py-1 backdrop-blur-xs"
                    >
                      {pill}
                    </span>
                  )
                )}
              </div>
            </div>

            <div className="mt-8 sm:mt-10">
              <HeroTripPlanner />
            </div>
          </div>
        </section>

        {/* Popular Destinations */}
        <section className="container py-14 sm:py-20">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Curated Discovery
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                Popular Destinations
              </h2>
              <p className="max-w-xl text-sm text-muted-foreground">
                Explore curated guides with daily cost bands, seasonal timing, and one-click trip
                pre-filling.
              </p>
            </div>
            <Button variant="outline" asChild className="w-full gap-1.5 sm:w-fit">
              <Link href="/explore">
                Explore all destinations <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {popularDestinations.map((dest) => (
              <Link
                key={dest.slug}
                href={`/destinations/${dest.slug}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-elevated"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-muted">
                  <img
                    src={dest.coverImage}
                    alt={`${dest.name}, ${dest.country}`}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                  <div className="absolute left-3 top-3 flex gap-1.5">
                    <Badge className="bg-slate-950/75 text-white backdrop-blur-xs">
                      {dest.country}
                    </Badge>
                  </div>
                  <div className="absolute bottom-3 right-3 rounded-full bg-card/95 px-2.5 py-1 text-xs font-semibold tabular-nums text-primary shadow-xs">
                    ~{formatMoney(dest.avgDailyCostMid, dest.currency)}/day
                  </div>
                </div>
                <div className="flex flex-1 flex-col justify-between space-y-3 p-5">
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-lg font-semibold group-hover:text-primary">
                        {dest.name}
                      </h3>
                      <span className="text-xs text-muted-foreground">
                        {dest.recommendedDays} days
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">Best: {dest.bestSeason}</p>
                    <p className="line-clamp-2 pt-0.5 text-sm leading-relaxed text-muted-foreground">
                      {dest.summary}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 border-t border-border/60 pt-3">
                    {(dest.categories || []).slice(0, 3).map((cat) => (
                      <Badge key={cat} variant="muted" className="text-[11px]">
                        {cat}
                      </Badge>
                    ))}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-y border-border bg-card py-14 sm:py-20">
          <div className="container">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                End-to-End Workflow
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
                How TripCraft AI works
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Real travel engineering behind every day plan—not just a generic chat prompt.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {HOW_IT_WORKS.map((item) => (
                <div
                  key={item.step}
                  className="relative flex flex-col justify-between rounded-2xl border border-border/80 bg-background p-6 transition-colors hover:border-primary/40"
                >
                  <div>
                    <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 font-display text-sm font-bold text-primary">
                      {item.step}
                    </div>
                    <h3 className="mt-4 font-display text-lg font-semibold">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* AI Itinerary Demonstration */}
        <section className="container py-14 sm:py-20">
          <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-4 lg:col-span-5">
              <Badge variant="secondary" className="gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Structured AI Pipeline
              </Badge>
              <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                Day-wise itineraries with transparent cost &amp; place verification
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Switch between sample trip styles to inspect how TripCraft AI organizes morning,
                afternoon, and evening blocks, tracks travel time, and labels verified vs. estimated
                costs.
              </p>
              <ul className="space-y-2.5 pt-1 text-sm text-foreground">
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>Zod-validated JSON pipeline before database persistence</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>Time-overlap conflict detection and realistic pace limits</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>Coordinates grounded via Geoapify &amp; weather forecasts</span>
                </li>
              </ul>
            </div>
            <div className="lg:col-span-7">
              <ItineraryDemo />
            </div>
          </div>
        </section>

        {/* Asymmetric Feature Pillars */}
        <section className="border-y border-border bg-card py-14 sm:py-20">
          <div className="container">
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Primary Budget Pillar (7 cols) */}
              <div className="flex flex-col justify-between rounded-3xl border border-border/80 bg-background p-6 sm:p-8 lg:col-span-7">
                <div className="space-y-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-primary dark:bg-emerald-950/60">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <h3 className="font-display text-2xl font-bold">
                    Decimal-Safe Budget &amp; Expense Splitting
                  </h3>
                  <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                    Allocate budgets across 9 travel categories, upload receipts, convert foreign
                    currencies with stored exchange rates, and settle group tabs with minimal
                    transfers.
                  </p>
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-border bg-card p-4 text-xs space-y-1.5">
                    <div className="flex items-center justify-between font-semibold">
                      <span className="flex items-center gap-1.5">
                        <Receipt className="h-3.5 w-3.5 text-primary" />
                        4 Split Methods
                      </span>
                      <span className="text-success">Decimal exact</span>
                    </div>
                    <p className="text-muted-foreground">
                      Equal, Exact Amount, Percentage, and Share-based participant splits.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-border bg-card p-4 text-xs space-y-1.5">
                    <div className="font-semibold text-foreground">Greedy Settlement Matching</div>
                    <p className="text-muted-foreground">
                      Matches largest debtor with largest creditor to minimize reimbursements.
                    </p>
                  </div>
                </div>
              </div>

              {/* Stacked Secondary Pillars (5 cols) */}
              <div className="flex flex-col gap-6 lg:col-span-5">
                <div className="rounded-3xl border border-border/80 bg-background p-6 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-secondary dark:bg-teal-950/60">
                      <Route className="h-5 w-5" />
                    </div>
                    <h3 className="font-display text-lg font-semibold">
                      2-Opt Route Optimization
                    </h3>
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Visualize day-wise color routes on MapLibre GL and reorder stops via Nearest
                    Neighbor + 2-opt while keeping locked activities fixed.
                  </p>
                </div>

                <div className="rounded-3xl border border-border/80 bg-background p-6 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                      <Users className="h-5 w-5" />
                    </div>
                    <h3 className="font-display text-lg font-semibold">
                      Real-Time Group Collaboration
                    </h3>
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Invite friends as Editors or Viewers, discuss activities, vote on places, share
                    packing checklists, and sync changes live via Ably.
                  </p>
                  <div className="flex items-center gap-2 pt-1 text-xs font-medium text-primary">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Optimistic updates with version conflict guards
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Travel Inspiration */}
        <section className="container py-14 sm:py-20">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Travel Inspiration
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Browse by travel mood
            </h2>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SPOTLIGHTS.map((spot) => (
              <Link
                key={spot.title}
                href={spot.href}
                className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-border bg-slate-900 sm:aspect-[4/5]"
              >
                <img
                  src={spot.image}
                  alt={spot.title}
                  className="absolute inset-0 h-full w-full object-cover opacity-75 transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
                <div className="relative z-10 flex h-full flex-col justify-end p-5 text-white">
                  <p className="text-xs font-medium text-emerald-300">{spot.region}</p>
                  <h3 className="mt-1 font-display text-lg font-semibold">{spot.title}</h3>
                  <p className="mt-1 text-xs text-slate-200">{spot.note}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-border bg-card py-14 sm:py-20">
          <div className="container max-w-3xl">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">FAQ</p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
                Frequently asked questions
              </h2>
            </div>

            <Accordion type="single" collapsible className="mt-8">
              {FAQS.map((item, index) => (
                <AccordionItem key={item.q} value={`faq-${index}`}>
                  <AccordionTrigger className="text-left text-sm sm:text-base">
                    {item.q}
                  </AccordionTrigger>
                  <AccordionContent className="leading-relaxed">{item.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>

        {/* Final CTA */}
        <section className="container py-14 sm:py-20">
          <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-primary px-6 py-10 text-white shadow-elevated sm:px-12 sm:py-12 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-2">
              <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                Ready to craft your next trip?
              </h2>
              <p className="text-sm text-emerald-50 sm:text-base">
                Create a free account to build AI-assisted day itineraries, optimize routes, and
                collaborate with your travel crew.
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Button variant="accent" size="lg" asChild className="w-full font-semibold sm:w-auto">
                <Link href="/register">Start Planning Free</Link>
              </Button>
              <Button
                variant="outline"
                size="lg"
                asChild
                className="w-full border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white sm:w-auto"
              >
                <Link href="/explore">Browse Destinations</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
