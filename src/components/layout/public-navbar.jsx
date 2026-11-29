"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Menu, ArrowRight, Compass, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "/explore", label: "Explore" },
  { href: "/features", label: "Features" },
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/about", label: "About" },
];

export function PublicNavbar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/70 bg-background/85 backdrop-blur-lg">
      <div className="container flex h-16 items-center justify-between gap-3">
        <BrandLogo />

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 rounded-full border border-border/80 bg-card/80 p-1 shadow-xs md:flex"
        >
          {NAV_LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <ThemeToggle />
          {session?.user ? (
            <Button asChild size="sm" className="gap-1.5 rounded-full px-4">
              <Link href="/dashboard">
                Dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild className="rounded-full">
                <Link href="/login">Sign In</Link>
              </Button>
              <Button size="sm" asChild className="gap-1.5 rounded-full px-4">
                <Link href="/register">
                  Get Started <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 md:hidden">
          <ThemeToggle />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Open navigation menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="flex w-[86vw] max-w-sm flex-col justify-between p-5">
              <div className="space-y-6">
                <SheetTitle>
                  <BrandLogo showTagline />
                </SheetTitle>

                <nav aria-label="Mobile menu" className="flex flex-col gap-1.5">
                  {NAV_LINKS.map((link) => {
                    const active = pathname === link.href;
                    return (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={() => setOpen(false)}
                        className={cn(
                          "flex min-h-[44px] items-center justify-between rounded-xl px-3.5 py-2.5 text-base font-medium transition-colors",
                          active
                            ? "bg-primary/10 text-primary"
                            : "text-foreground hover:bg-muted"
                        )}
                      >
                        {link.label}
                        <ArrowRight className="h-4 w-4 opacity-50" />
                      </Link>
                    );
                  })}
                  <Link
                    href="/contact"
                    onClick={() => setOpen(false)}
                    className="flex min-h-[44px] items-center justify-between rounded-xl px-3.5 py-2.5 text-base font-medium text-foreground hover:bg-muted"
                  >
                    Contact &amp; Support
                    <ArrowRight className="h-4 w-4 opacity-50" />
                  </Link>
                </nav>

                <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
                  <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                    <Sparkles className="h-3.5 w-3.5" />
                    Quick Launch
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Build a custom multi-day itinerary with route optimization and budget tracking.
                  </p>
                  <Button asChild size="sm" className="mt-3 w-full gap-1.5" onClick={() => setOpen(false)}>
                    <Link href="/trips/new">
                      <Compass className="h-4 w-4" />
                      Plan a New Trip
                    </Link>
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 border-t border-border pt-4">
                {session?.user ? (
                  <Button asChild size="lg" onClick={() => setOpen(false)}>
                    <Link href="/dashboard">Go to Dashboard</Link>
                  </Button>
                ) : (
                  <>
                    <Button variant="outline" size="lg" asChild onClick={() => setOpen(false)}>
                      <Link href="/login">Sign In</Link>
                    </Button>
                    <Button size="lg" asChild onClick={() => setOpen(false)}>
                      <Link href="/register">Create Free Account</Link>
                    </Button>
                  </>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
