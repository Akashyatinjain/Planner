import Link from "next/link";
import {
  Sparkles,
  Route,
  Wallet,
  Users,
  CloudSun,
  MessageSquare,
  FileText,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Features",
  description:
    "Explore TripCraft AI capabilities: AI itineraries, route optimization, decimal-safe budgeting, expense splitting, real-time collaboration, and weather integration.",
};

const FEATURES = [
  {
    icon: Sparkles,
    title: "Provider-Agnostic AI Itinerary Pipeline",
    description:
      "Combines Geoapify place data, OpenWeather forecasts, and Gemini or OpenAI models behind strict Zod schemas to build balanced, conflict-checked daily plans.",
  },
  {
    icon: Route,
    title: "2-Opt Smart Route Optimization",
    description:
      "Uses OpenRouteService distance/duration matrices, Nearest Neighbor initialization, and 2-opt swaps while keeping locked activities fixed in place.",
  },
  {
    icon: Wallet,
    title: "Decimal-Safe Budget & Expense Splitting",
    description:
      "Tracks category budgets, multi-currency receipts with exchange rates, and Splitwise-style equal, exact, percentage, or share-based splits.",
  },
  {
    icon: Users,
    title: "Real-Time Group Collaboration",
    description:
      "Invite members with Owner, Editor, or Viewer permissions, edit live via Ably, vote on stops, comment on activities, and share packing checklists.",
  },
  {
    icon: MessageSquare,
    title: "Context-Aware AI Travel Assistant",
    description:
      "Conversational assistant armed with controlled server-side tools to preview itinerary modifications and budget deltas before saving.",
  },
  {
    icon: CloudSun,
    title: "Weather-Aware Scheduling",
    description:
      "Displays temperature, humidity, wind, rain probability, and sunrise/sunset forecasts alongside outdoor activities.",
  },
  {
    icon: FileText,
    title: "Exports, Documents & Read-Only Links",
    description:
      "Export itineraries as PDF or calendar (.ics) files, store tickets in Cloudinary, and generate revocable share links.",
  },
  {
    icon: ShieldCheck,
    title: "Server-Verified Security & Privacy",
    description:
      "Auth.js sessions, Redis rate limiting, server-side authorization checks, full JSON personal data export, and account deletion.",
  },
];

export default function FeaturesPage() {
  return (
    <div className="container py-14 sm:py-20">
      <div className="max-w-2xl space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Capabilities</p>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Built for real-world travel logistics
        </h1>
        <p className="text-muted-foreground">
          Every module in TripCraft AI solves concrete planning friction—without sacrificing data
          transparency or financial precision.
        </p>
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((feat) => {
          const Icon = feat.icon;
          return (
            <Card key={feat.title} className="flex flex-col justify-between">
              <CardHeader>
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-primary dark:bg-emerald-950/60">
                  <Icon className="h-5 w-5" />
                </div>
                <CardTitle className="text-base">{feat.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed text-muted-foreground">
                {feat.description}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="mt-12 flex flex-wrap items-center gap-4">
        <Button asChild size="lg" className="gap-2">
          <Link href="/trips/new">
            Launch Trip Wizard <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link href="/explore">Explore Destinations</Link>
        </Button>
      </div>
    </div>
  );
}
