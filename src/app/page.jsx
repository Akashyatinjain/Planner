import Link from "next/link";
import {
  ArrowRight,
  Compass,
  Route,
  Wallet,
  Sparkles,
  CalendarCheck,
  Mountain,
  Waves,
  Landmark,
  Flame,
  Tent,
  Car,
  Trees,
  Utensils,
  Sun,
  Gem,
  Train,
  Users,
} from "lucide-react";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { PublicFooter } from "@/components/layout/public-footer";
import { HeroTripPlanner } from "@/components/landing/hero-trip-planner";
import { ItineraryDemo } from "@/components/landing/itinerary-demo";
import { TravelPostcard } from "@/components/heritage/travel-postcard";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { getDestinationsSafe } from "@/lib/curated-destinations";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

const EXPERIENCES = [
  { label: "Mountains", subtitle: "Himalayas & Ghats", icon: Mountain, query: "Mountains" },
  { label: "Beaches", subtitle: "Konkan & Goa", icon: Waves, query: "Beaches" },
  { label: "Heritage", subtitle: "Forts & Havelis", icon: Landmark, query: "Heritage" },
  { label: "Spiritual journeys", subtitle: "Ghats & Temples", icon: Flame, query: "Spiritual journeys" },
  { label: "Adventure", subtitle: "Passes & Trails", icon: Tent, query: "Adventure" },
  { label: "Road trips", subtitle: "Highways & Bends", icon: Car, query: "Road trips" },
  { label: "Wildlife", subtitle: "Groves & Reserves", icon: Trees, query: "Wildlife" },
  { label: "Food trails", subtitle: "Regional Thalis", icon: Utensils, query: "Food trails" },
  { label: "Festivals", subtitle: "Crafts & Melas", icon: Sun, query: "Culture" },
  { label: "Hidden gems", subtitle: "Quiet Villages", icon: Gem, query: "Hidden gems" },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    hindi: "यात्रा रूपरेखा",
    title: "Capture your journey constraints",
    description:
      "Set origin, region, dates, pace, dietary preferences (Vegetarian, Jain, Halal), and ₹ budget across a 5-step guided journal.",
  },
  {
    step: "02",
    hindi: "सत्यापित मार्ग",
    title: "Ground in real place coordinates & seasons",
    description:
      "Cross-reference real place data, monsoon/permit advisories, and mountain hill-road speeds rather than relying on unverified claims.",
  },
  {
    step: "03",
    hindi: "साझा सफ़र",
    title: "Optimize routes & plan together",
    description:
      "Refine daily rail & road sequences with Nearest-Neighbor + 2-opt routing, lock favourite stops, and collaborate live with friends.",
  },
  {
    step: "04",
    hindi: "लेखा-जोखा",
    title: "Track ₹ expenses to the last paisa",
    description:
      "Manage category envelopes, split shared fares cleanly with integer minor-unit precision, and settle balances clearly.",
  },
];

const FAQS = [
  {
    q: "Does TripCraft AI invent hotel tariffs, ticket prices, or train availability?",
    a: "No. Every destination card, itinerary stop, stay band, and transport corridor distinguishes verified venue details from curated estimates using explicit status badges (Verified, Estimated, or Unavailable).",
  },
  {
    q: "What makes Safar Sathi AI different from a generic chatbot?",
    a: "Safar Sathi runs verified server tools—checking real itinerary timings, route distances, weather horizons, and regional Indian advisories—and shows you a complete cost/route diff before saving any change.",
  },
  {
    q: "Can friends collaborate and split trip expenses in INR or other currencies?",
    a: "Yes. Invite editors or viewers with expiring cryptographic links, keep shared notes and packing checklists synced, log multi-currency bills, and settle debts cleanly.",
  },
  {
    q: "How does route optimization handle hill stations and coastal roads?",
    a: "Mountain corridors (such as Himachal, Uttarakhand, Ladakh, and Sikkim) automatically apply conservative average road speeds and extra transfer buffers alongside 2-opt stop ordering.",
  },
  {
    q: "Can I export my travel diary offline?",
    a: "You can export itineraries cleanly as printable PDFs, calendar schedules (.ics), CSV sheets, or read-only revocable shared journey links.",
  },
];

export default async function LandingPage() {
  const allDestinations = await getDestinationsSafe();
  const indianPostcards = allDestinations.filter((d) => d.isIndian).slice(0, 8);
  const featuredPostcards =
    indianPostcards.length > 0 ? indianPostcards : allDestinations.slice(0, 6);

  return (
    <div className="flex min-h-screen flex-col">
      <PublicNavbar />

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {/* Cinematic Full-Viewport Indian Heritage Hero */}
        <section className="relative overflow-hidden border-b border-border bg-[#293B59]">
          <img
            src="/illustrations/hero/india-heritage-hero.webp"
            alt="Vintage gouache sunset over Rajasthani fortress ramparts, arched railway bridge, and mountain highway"
            className="animate-hero-drift absolute inset-0 h-full w-full object-cover opacity-85"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#181B18]/92 via-[#29241F]/48 to-[#293B59]/45"
            aria-hidden="true"
          />

          <div className="container relative z-10 flex min-h-[calc(100svh-4rem)] flex-col justify-between gap-8 py-10 sm:py-14 lg:py-16">
            <div className="grid gap-6 pt-2 lg:grid-cols-12 lg:items-end">
              <div className="animate-gentle-rise space-y-4 text-[#FFF9EF] lg:col-span-8">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#C69B50]/45 bg-[#29241F]/65 px-3.5 py-1 text-xs font-medium text-[#F5EBDD] backdrop-blur-xs">
                  <Compass className="h-3.5 w-3.5 text-[#C69B50]" aria-hidden="true" />
                  <span>सफ़र — Digital Indian Travel Journal</span>
                </div>

                <h1 className="space-y-1.5">
                  <span className="block font-hindi text-[clamp(2.3rem,5.8vw,4.6rem)] font-normal leading-[1.06] tracking-normal text-[#FFF9EF] drop-shadow-sm">
                    चलो, भारत घूमते हैं।
                  </span>
                  <span className="block font-editorial text-[clamp(1.6rem,3.4vw,2.75rem)] font-semibold leading-tight text-[#F5EBDD]">
                    India, one journey at a time.
                  </span>
                </h1>

                <p className="max-w-2xl text-sm leading-relaxed text-[#F5EBDD]/90 sm:text-base">
                  Discover extraordinary regions, craft grounded day-by-day diaries, optimize
                  scenic rail &amp; road routes, and track every rupee together cleanly.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Button asChild size="lg" className="gap-2 px-6">
                    <Link href="/trips/new">
                      Plan My Journey
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button
                    asChild
                    size="lg"
                    variant="outline"
                    className="border-[#F5EBDD]/40 bg-[#29241F]/55 text-[#FFF9EF] hover:bg-[#29241F]/80 hover:text-[#FFF9EF]"
                  >
                    <Link href="/explore">Explore India</Link>
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-[#F5EBDD] lg:col-span-4 lg:justify-end">
                {["Honest Place Grounding", "2-Opt Routes", "Minor-Unit ₹ Budgets", "Safar Sathi AI"].map(
                  (pill) => (
                    <span
                      key={pill}
                      className="rounded-full border border-[#F5EBDD]/20 bg-[#29241F]/60 px-3 py-1 backdrop-blur-xs"
                    >
                      {pill}
                    </span>
                  )
                )}
              </div>
            </div>

            <div className="w-full">
              <HeroTripPlanner />
            </div>
          </div>
        </section>

        {/* Illustrated Destination Postcards */}
        <section className="container py-14 sm:py-20">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-1.5">
              <p className="font-hindi text-sm text-primary">
                दर्शनीय भारत · Regional Stories
              </p>
              <h2 className="font-editorial text-3xl font-bold tracking-tight sm:text-4xl">
                Curated Heritage Postcards
              </h2>
              <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
                Hand-painted regional postcards pairing vintage Indian craft with honest daily
                budget estimates and seasonal timing.
              </p>
            </div>
            <Button variant="outline" asChild className="w-full gap-1.5 sm:w-fit">
              <Link href="/explore">
                View all regions <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featuredPostcards.map((dest) => (
              <Link key={dest.slug} href={`/destinations/${dest.slug}`} className="block h-full">
                <TravelPostcard
                  imageSrc={dest.coverImage}
                  imageAlt={`${dest.name} — vintage Indian gouache illustration`}
                  regionLabel={dest.state || dest.country}
                  badgeText={dest.recommendedDays ? `${dest.recommendedDays}D Est.` : "Postcard"}
                  className="h-full"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    {dest.regionSubtitle || `${dest.name} · ${dest.country}`}
                  </p>
                  <h3 className="mt-1 font-editorial text-xl font-bold text-foreground group-hover:text-primary">
                    {dest.name}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-muted-foreground">
                    {dest.summary}
                  </p>
                  <div className="mt-4 flex items-center justify-between border-t border-dashed border-border pt-3 text-xs">
                    <span className="text-muted-foreground">{dest.bestSeason}</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      ~{formatMoney(dest.avgDailyCostMid, dest.currency)}/day
                    </span>
                  </div>
                </TravelPostcard>
              </Link>
            ))}
          </div>
        </section>

        {/* Explore by Experience (Block-Print Textured Section) */}
        <section className="border-y border-border bg-block-print py-14 sm:py-20">
          <div className="container">
            <div className="mx-auto max-w-2xl space-y-2 text-center">
              <p className="font-hindi text-sm text-primary">अन्वेषण · Travel Moods</p>
              <h2 className="font-editorial text-3xl font-bold tracking-tight sm:text-4xl">
                Explore India by Experience
              </h2>
              <p className="text-sm text-muted-foreground sm:text-base">
                Filter curated itineraries across ten distinctly Indian travel rhythms.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-5">
              {EXPERIENCES.map((exp) => {
                const Icon = exp.icon;
                return (
                  <Link
                    key={exp.label}
                    href={`/explore?category=${encodeURIComponent(exp.query)}`}
                    className="group flex flex-col items-start gap-2.5 rounded-xl border border-border bg-card p-4 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-elevated"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/35 bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="font-editorial text-base font-bold text-foreground">
                        {exp.label}
                      </h3>
                      <p className="text-xs text-muted-foreground">{exp.subtitle}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* Railway-Inspired Travel Diary Showcase */}
        <section className="container py-14 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-5">
              <p className="font-hindi text-sm text-primary">सफ़रनामा · The Route Diary</p>
              <h2 className="font-editorial text-3xl font-bold tracking-tight sm:text-4xl">
                Every stop connected like a classic Indian railway map.
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Switch between curated regional day timelines below. Verified venues, transparent
                daily budgets in ₹, and realistic inter-stop travel estimates work together
                seamlessly.
              </p>
              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
                <img
                  src="/illustrations/transport/indian-railway.webp"
                  alt="Vintage Indian mountain steam train crossing stone arched bridge — gouache illustration"
                  className="aspect-[16/9] w-full object-cover"
                />
                <div className="flex items-center justify-between px-4 py-2.5 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5 font-medium text-foreground">
                    <Train className="h-3.5 w-3.5 text-primary" /> Vintage Hill Rail Artwork
                  </span>
                  <span>Multi-mode &amp; 2-Opt Routing</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <ItineraryDemo />
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-y border-border bg-card py-14 sm:py-20">
          <div className="container">
            <div className="mx-auto max-w-2xl space-y-2 text-center">
              <p className="font-hindi text-sm text-primary">सफ़र — The Journey</p>
              <h2 className="font-editorial text-3xl font-bold tracking-tight sm:text-4xl">
                From rough notes to a stitched journey diary
              </h2>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {HOW_IT_WORKS.map((item) => (
                <div
                  key={item.step}
                  className="flex flex-col justify-between rounded-xl border border-border bg-background/60 p-5 shadow-soft"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold tracking-widest text-primary">
                        STAGE {item.step}
                      </span>
                      <span className="font-hindi text-xs text-accent">{item.hindi}</span>
                    </div>
                    <h3 className="mt-3 font-editorial text-xl font-bold text-foreground">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                      {item.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Core Platform Capabilities Strip */}
        <section className="container py-14 sm:py-16">
          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                icon: Route,
                title: "2-Opt & Terrain-Aware Routing",
                desc: "Orders stops spatially around your locked favourites with explicit hill-terrain buffers.",
              },
              {
                icon: Wallet,
                title: "Indian Rupee ₹ Expense Journal",
                desc: "Penny-exact splits across family or friends with transparent settlement recommendations.",
              },
              {
                icon: Users,
                title: "Safar Sathi & Group Notes",
                desc: "Collaborate via expiring invite links and confirm assistant diffs before anything changes.",
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="flex items-start gap-3.5 rounded-xl border border-border bg-card p-5 shadow-soft"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary/10 text-secondary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-editorial text-lg font-bold">{feat.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                      {feat.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-border bg-card/60 py-14 sm:py-20">
          <div className="container max-w-3xl">
            <div className="mb-8 space-y-2 text-center">
              <p className="font-hindi text-sm text-primary">जिज्ञासा · Clarity First</p>
              <h2 className="font-editorial text-3xl font-bold tracking-tight">
                Frequently Asked Questions
              </h2>
            </div>

            <Accordion type="single" collapsible className="space-y-3">
              {FAQS.map((item, idx) => (
                <AccordionItem
                  key={item.q}
                  value={`faq-${idx}`}
                  className="rounded-xl border border-border bg-card px-5 shadow-xs"
                >
                  <AccordionTrigger className="text-left font-editorial text-base font-bold sm:text-lg">
                    {item.q}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                    {item.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>

        {/* Closing Journal Callout */}
        <section className="bg-[#293B59] py-14 text-[#F5EBDD] sm:py-16">
          <div className="container flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div className="space-y-2">
              <p className="font-hindi text-xl text-[#D6AD6B]">
                मंज़िल से खूबसूरत सफ़र।
              </p>
              <h2 className="font-editorial text-3xl font-bold text-[#FFF9EF]">
                Ready to open your first chapter?
              </h2>
              <p className="max-w-xl text-sm text-[#F5EBDD]/80">
                Start with a blank itinerary or explore curated Indian regions with honest
                estimates and real route tools.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="gap-2">
                <Link href="/trips/new">
                  <CalendarCheck className="h-4 w-4" />
                  Create Your Journey
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-[#F5EBDD]/35 bg-transparent text-[#FFF9EF] hover:bg-white/10 hover:text-[#FFF9EF]"
              >
                <Link href="/register">Create Account</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
