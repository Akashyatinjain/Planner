"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Compass,
  Copy,
  Download,
  Globe,
  Laptop,
  Share,
  ShieldCheck,
  Smartphone,
  Sparkles,
  WifiOff,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { usePwaInstall } from "@/components/pwa/pwa-install-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const PRODUCTION_APP_URL = "https://tripcraft-ai-dun.vercel.app/";

export function DownloadAppClient() {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePwaInstall();
  const [copied, setCopied] = useState(false);

  async function handleCopyUrl() {
    const targetUrl =
      typeof window !== "undefined" && window.location.hostname !== "localhost"
        ? `${window.location.origin}/`
        : PRODUCTION_APP_URL;

    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      toast.success("App link copied to clipboard");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Copy failed — copy the link manually.");
    }
  }

  async function handleOneTapInstall() {
    const accepted = await promptInstall();
    if (!accepted) {
      toast.info("Install prompt dismissed — you can install anytime via your browser menu.");
    }
  }

  return (
    <div className="space-y-10">
      {/* Hero Showcase Card */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-elevated">
        <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-12 lg:items-center lg:gap-10">
          <div className="space-y-4 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-primary text-primary-foreground">Installable Web App (PWA)</Badge>
              <Badge variant="outline">Android · iOS · Windows · macOS</Badge>
              {isInstalled && (
                <Badge className="gap-1 bg-[#344C3D] text-[#FFF9EF]">
                  <CheckCircle2 className="h-3 w-3" />
                  Running in App Mode
                </Badge>
              )}
            </div>

            <p className="font-hindi text-sm text-primary">
              चलता-फिरता सफ़रनामा · Mobile &amp; Desktop App Edition
            </p>
            <h1 className="font-editorial text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
              Download &amp; Install TripCraft AI
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Add TripCraft AI directly to your phone&apos;s home screen or desktop taskbar with zero
              app-store delays. Launch full-screen without browser bars, explore all 100 Indian
              destinations, and keep offline diary fallback ready.
            </p>

            {/* Primary Install CTA */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {isInstalled ? (
                <Button asChild size="lg" className="gap-2 bg-[#344C3D] text-[#FFF9EF] hover:bg-[#344C3D]/90">
                  <Link href="/explore">
                    <Compass className="h-4 w-4" />
                    App Installed — Open Explore India
                  </Link>
                </Button>
              ) : canInstall ? (
                <Button size="lg" onClick={handleOneTapInstall} className="gap-2">
                  <Download className="h-4 w-4" />
                  Install TripCraft AI Now
                </Button>
              ) : (
                <Button asChild size="lg" variant="default" className="gap-2">
                  <a href="#platform-install-guides">
                    <Smartphone className="h-4 w-4" />
                    {isIOS ? "See iPhone Install Steps" : "See One-Click Install Guide"}
                  </a>
                </Button>
              )}

              <Button type="button" variant="outline" size="lg" onClick={handleCopyUrl} className="gap-2">
                {copied ? <CheckCircle2 className="h-4 w-4 text-[#344C3D]" /> : <Copy className="h-4 w-4" />}
                {copied ? "Link Copied" : "Copy App URL"}
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
              <Globe className="h-3.5 w-3.5 text-primary" />
              <span>Live app endpoint:</span>
              <code className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-foreground">
                {PRODUCTION_APP_URL}
              </code>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center rounded-2xl border border-border/80 bg-[#293B59] p-6 text-center text-[#FFF9EF] lg:col-span-4">
            <img
              src="/icons/icon-512.png"
              alt="TripCraft AI App Emblem"
              width={144}
              height={144}
              className="h-32 w-32 rounded-3xl border-2 border-[#C69B50]/65 shadow-elevated sm:h-36 sm:w-36"
            />
            <p className="mt-4 font-editorial text-xl font-bold text-[#FFF9EF]">TripCraft AI</p>
            <p className="text-xs text-[#F5EBDD]/80">Dream · Plan · Explore India</p>
            <p className="mt-2 rounded-full border border-[#C69B50]/45 bg-[#1D2B42] px-3 py-1 text-[11px] text-[#D6AD6B]">
              Standalone App · Automatic Sync
            </p>
          </div>
        </div>
      </section>

      {/* Highlights Grid */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: Zap,
            title: "Instant App Launch",
            desc: "Opens in its own clean standalone window directly from your home screen, dock, or Windows Start Menu.",
          },
          {
            icon: WifiOff,
            title: "Offline Travel Shell",
            desc: "Service worker caches core discovery pages and regional artwork smoothly while keeping auth sessions strictly private.",
          },
          {
            icon: Sparkles,
            title: "App Shortcuts",
            desc: "Long-press or right-click the app icon to jump straight into Explore 100 Destinations or Plan Trip.",
          },
          {
            icon: ShieldCheck,
            title: "Always Up to Date",
            desc: "Connected securely to tripcraft-ai-dun.vercel.app so new destinations, itineraries, and fixes stay synced.",
          },
        ].map((item) => (
          <Card key={item.title}>
            <CardContent className="space-y-2.5 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
                <item.icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="font-editorial text-lg font-bold">{item.title}</h2>
              <p className="text-xs leading-relaxed text-muted-foreground">{item.desc}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      {/* Platform-by-Platform Installation Steps */}
      <section id="platform-install-guides" className="space-y-5 scroll-mt-24">
        <div>
          <p className="font-hindi text-xs text-primary">हर डिवाइस के लिए · Installation Guide</p>
          <h2 className="font-editorial text-2xl font-bold sm:text-3xl">
            How to Install on Your Device
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 font-editorial text-xl">
                <Smartphone className="h-5 w-5 text-primary" />
                Android (Chrome / Edge)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm text-muted-foreground">
              <p>
                1. Open <strong className="text-foreground">tripcraft-ai-dun.vercel.app</strong> in
                Chrome or Samsung Internet.
              </p>
              <p>
                2. Tap the <strong className="text-foreground">Install TripCraft AI</strong> banner
                above or open the top-right <strong className="text-foreground">⋮ Menu</strong>.
              </p>
              <p>
                3. Select <strong className="text-foreground">Install app</strong> (or{" "}
                <em>Add to Home screen</em>) — the TripCraft AI icon appears in your Android app
                drawer automatically.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 font-editorial text-xl">
                <Share className="h-5 w-5 text-secondary" />
                iPhone &amp; iPad (Safari)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm text-muted-foreground">
              <p>
                1. Open <strong className="text-foreground">tripcraft-ai-dun.vercel.app</strong> in
                Apple Safari on iOS/iPadOS.
              </p>
              <p>
                2. Tap the <strong className="text-foreground">Share</strong> icon (square with
                upward arrow) in Safari&apos;s toolbar.
              </p>
              <p>
                3. Scroll gently and tap{" "}
                <strong className="text-foreground">Add to Home Screen</strong> →{" "}
                <strong className="text-foreground">Add</strong>.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 font-editorial text-xl">
                <Laptop className="h-5 w-5 text-primary" />
                Windows &amp; macOS Desktop
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm text-muted-foreground">
              <p>
                1. Visit <strong className="text-foreground">tripcraft-ai-dun.vercel.app</strong> in
                Chrome, Microsoft Edge, or Safari (macOS Sonoma+).
              </p>
              <p>
                2. Click the <strong className="text-foreground">Install App</strong> button on this
                page or the monitor/download icon at the right edge of your address bar.
              </p>
              <p>
                3. Pin TripCraft AI to your <strong className="text-foreground">Windows Taskbar</strong>{" "}
                or <strong className="text-foreground">macOS Dock</strong> cleanly.
              </p>
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
