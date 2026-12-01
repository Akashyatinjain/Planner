"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Menu, ArrowRight, Compass, Sparkles, Download } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { PUBLIC_NAV_ITEMS } from "@/config/navigation";
import { cn } from "@/lib/utils";

export function PublicNavbar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 w-full transition-all duration-300",
        scrolled
          ? "border-b border-border/80 bg-background/92 shadow-soft backdrop-blur-md"
          : "border-b border-border/50 bg-background/80 backdrop-blur-sm"
      )}
    >
      <div className="container flex h-16 items-center justify-between gap-3">
        <BrandLogo />

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 rounded-full border border-border/80 bg-card/85 px-1.5 py-1 shadow-xs md:flex"
        >
          {PUBLIC_NAV_ITEMS.map((link) => {
            const active = pathname === link.href || (link.href !== "/" && pathname.startsWith(link.href));
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary/12 text-primary"
                    : "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="hidden gap-1.5 rounded-full lg:inline-flex"
          >
            <Link href="/download">
              <Download className="h-3.5 w-3.5 text-primary" />
              Get App
            </Link>
          </Button>
          <ThemeToggle />
          {session?.user ? (
            <Button asChild size="sm" className="gap-1.5 rounded-full px-4">
              <Link href="/dashboard">
                Journal <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild className="rounded-full">
                <Link href="/login">Sign In</Link>
              </Button>
              <Button size="sm" asChild className="gap-1.5 rounded-full px-4">
                <Link href="/register">
                  Begin Journey <ArrowRight className="h-3.5 w-3.5" />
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
            <SheetContent
              side="right"
              className="flex w-[86vw] max-w-sm flex-col justify-between bg-background p-5"
            >
              <div className="space-y-6">
                <SheetTitle>
                  <BrandLogo showTagline />
                </SheetTitle>

                <nav aria-label="Mobile menu" className="flex flex-col gap-1.5">
                  {PUBLIC_NAV_ITEMS.map((link) => {
                    const active = pathname === link.href;
                    return (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={() => setOpen(false)}
                        className={cn(
                          "flex min-h-[44px] items-center justify-between rounded-xl px-3.5 py-2.5 text-base font-medium transition-colors",
                          active
                            ? "bg-primary/12 text-primary"
                            : "text-foreground hover:bg-muted"
                        )}
                      >
                        {link.label}
                        <Compass className="h-4 w-4 opacity-50" />
                      </Link>
                    );
                  })}
                  <Link
                    href="/download"
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex min-h-[44px] items-center justify-between rounded-xl px-3.5 py-2.5 text-base font-medium transition-colors",
                      pathname === "/download"
                        ? "bg-primary/12 text-primary"
                        : "text-foreground hover:bg-muted"
                    )}
                  >
                    Download App
                    <Download className="h-4 w-4 text-primary" />
                  </Link>
                </nav>
              </div>

              <div className="space-y-2.5 border-t border-border pt-4">
                {session?.user ? (
                  <Button asChild className="w-full gap-2">
                    <Link href="/dashboard" onClick={() => setOpen(false)}>
                      Open Travel Journal <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                ) : (
                  <>
                    <Button variant="outline" asChild className="w-full">
                      <Link href="/login" onClick={() => setOpen(false)}>
                        Sign In
                      </Link>
                    </Button>
                    <Button asChild className="w-full gap-2">
                      <Link href="/register" onClick={() => setOpen(false)}>
                        <Sparkles className="h-4 w-4" />
                        Begin Journey
                      </Link>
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
