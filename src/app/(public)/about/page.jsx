import Link from "next/link";
import { Compass, Shield, Cpu, Layers } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "About",
  description: "Learn about the mission and engineering philosophy behind TripCraft AI.",
};

export default function AboutPage() {
  return (
    <div className="container py-14 sm:py-20">
      <div className="max-w-3xl space-y-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">About Us</p>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Dream. Plan. Explore—with honest software craft.
        </h1>
        <p className="text-base leading-relaxed text-muted-foreground">
          TripCraft AI was built to bridge the gap between inspiring destination ideas and the real
          operational details of getting there: geographic proximity, transit time, weather
          windows, multi-currency budgets, and group expense settlements.
        </p>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader>
            <Cpu className="mb-2 h-6 w-6 text-primary" />
            <CardTitle className="text-lg">AI Grounded in Reality</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-muted-foreground">
            Instead of letting language models invent schedules or prices unchecked, we ground place
            queries with Geoapify, enrich with OpenWeather, validate outputs with Zod, and optimize
            routes mathematically.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <Layers className="mb-2 h-6 w-6 text-secondary" />
            <CardTitle className="text-lg">One Shared Workspace</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-muted-foreground">
            Itineraries, interactive maps, trip documents, group votes, packing lists, and expense
            splits live together so crews never juggle five disconnected spreadsheets.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <Shield className="mb-2 h-6 w-6 text-amber-500" />
            <CardTitle className="text-lg">Respectful Data Ownership</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-muted-foreground">
            Every traveler can export their full history in JSON, revoke shared itinerary links
            instantly, or permanently delete their account at any time.
          </CardContent>
        </Card>
      </div>

      <div className="mt-12 rounded-2xl border border-border bg-card p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
              <Compass className="h-5 w-5 text-primary" />
              Have feedback or partnership ideas?
            </h2>
            <p className="text-sm text-muted-foreground">
              We&apos;d love to hear how you plan trips with TripCraft AI.
            </p>
          </div>
          <Button asChild>
            <Link href="/contact">Get in Touch</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
