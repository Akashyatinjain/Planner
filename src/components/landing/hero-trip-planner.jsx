"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Calendar, Users, Wallet, Sparkles, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GlassPanel } from "@/components/heritage/glass-panel";

export function HeroTripPlanner() {
  const router = useRouter();
  const today = new Date();
  const defaultStart = new Date(today);
  defaultStart.setDate(today.getDate() + 14);
  const defaultEnd = new Date(defaultStart);
  defaultEnd.setDate(defaultStart.getDate() + 4);

  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState(defaultStart.toISOString().split("T")[0]);
  const [endDate, setEndDate] = useState(defaultEnd.toISOString().split("T")[0]);
  const [travellers, setTravellers] = useState("2");
  const [budget, setBudget] = useState("30000");

  function handleGenerate(e) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (origin.trim()) params.set("origin", origin.trim());
    if (destination.trim()) params.set("destination", destination.trim());
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    if (travellers) params.set("travellers", travellers);
    if (budget) params.set("budget", budget);
    router.push(`/trips/new?${params.toString()}`);
  }

  return (
    <GlassPanel className="p-4 sm:p-6">
      <form onSubmit={handleGenerate}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
          <span className="flex items-center gap-2 font-editorial text-base font-bold text-foreground">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            यात्रा योजना · Instant Journey Planner
          </span>
          <span className="text-xs text-muted-foreground">
            Opens the guided wizard with route estimates &amp; ₹ budgeting
          </span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="space-y-1.5 lg:col-span-3">
            <Label
              htmlFor="hero-origin"
              className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
            >
              <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Starting location
            </Label>
            <Input
              id="hero-origin"
              placeholder="e.g. Mumbai or Delhi"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="bg-card/90"
              required
            />
          </div>

          <div className="space-y-1.5 lg:col-span-3">
            <Label
              htmlFor="hero-destination"
              className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
            >
              <MapPin className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
              Destination
            </Label>
            <Input
              id="hero-destination"
              placeholder="e.g. Jaipur, Manali or Munnar"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="bg-card/90"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 min-[440px]:grid-cols-2 sm:col-span-2 lg:col-span-3">
            <div className="space-y-1.5">
              <Label
                htmlFor="hero-start"
                className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
              >
                <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Departure
              </Label>
              <Input
                id="hero-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-card/90"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="hero-end"
                className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
              >
                <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Return
              </Label>
              <Input
                id="hero-end"
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-card/90"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 min-[440px]:grid-cols-2 sm:col-span-2 lg:col-span-3">
            <div className="space-y-1.5">
              <Label
                htmlFor="hero-travellers"
                className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
              >
                <Users className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                Travellers
              </Label>
              <Input
                id="hero-travellers"
                type="number"
                min="1"
                max="20"
                value={travellers}
                onChange={(e) => setTravellers(e.target.value)}
                className="bg-card/90"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="hero-budget"
                className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
              >
                <Wallet className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                Budget (INR ₹)
              </Label>
              <Input
                id="hero-budget"
                type="number"
                min="1000"
                step="500"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="bg-card/90"
                required
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
          <p className="text-xs text-muted-foreground">
            Verified places · Honest estimates · Indian rail, hill &amp; coastal route support
          </p>
          <Button type="submit" size="lg" className="w-full gap-2 px-6 sm:w-auto">
            Generate My Trip
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </form>
    </GlassPanel>
  );
}
