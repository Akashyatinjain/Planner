"use client";

import Link from "next/link";
import { RefreshCw, Compass, WifiOff, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function OfflinePage() {
  return (
    <div className="container flex min-h-[75vh] items-center justify-center py-12">
      <Card className="w-full max-w-lg border-border bg-card shadow-elevated">
        <CardContent className="space-y-6 p-6 text-center sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <WifiOff className="h-7 w-7" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <p className="font-hindi text-sm text-primary">नेटवर्क से बाहर · Offline Pause</p>
            <h1 className="font-editorial text-3xl font-bold text-foreground">
              You&apos;re temporarily offline
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Your downloaded TripCraft AI app shell is ready, while live routes, budgets, and AI
              itineraries require a connection. Check your network and reload cleanly.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Button
              type="button"
              onClick={() => window.location.reload()}
              className="gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Retry Connection
            </Button>
            <Button asChild variant="outline" className="gap-2">
              <Link href="/explore">
                <Compass className="h-4 w-4" />
                Cached Destinations
              </Link>
            </Button>
          </div>

          <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Download className="h-3.5 w-3.5 text-primary" />
            Installed via TripCraft AI App Mode
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
