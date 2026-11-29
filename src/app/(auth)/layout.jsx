import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { CheckCircle2 } from "lucide-react";

const HIGHLIGHTS = [
  "Generate day-by-day itineraries grounded in real place coordinates and forecasts",
  "Optimize multi-stop sightseeing routes to cut unnecessary transit time",
  "Track shared trip budgets, upload receipts, and settle group splits clearly",
  "Collaborate live with friends via role-based permissions and shared notes",
];

export default function AuthLayout({ children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-slate-900 p-10 text-white lg:flex">
        <img
          src="https://images.unsplash.com/photo-1506929562872-bb421503ef21?auto=format&fit=crop&w=1400&q=80"
          alt="Scenic coastline and mountains"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-emerald-950/35" />
        <div className="relative z-10 flex items-center justify-between">
          <Link href="/" className="font-display text-xl font-bold tracking-tight text-white">
            TripCraft <span className="text-emerald-400">AI</span>
          </Link>
          <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-emerald-100 backdrop-blur-xs">
            Dream. Plan. Explore.
          </span>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <h2 className="font-display text-3xl font-bold leading-tight">
            Intelligent trip architecture, from first spark to settled receipts.
          </h2>
          <ul className="space-y-3 text-sm text-slate-200">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-slate-300">
          Crafted for solo explorers, families, and collaborative travel crews.
        </p>
      </div>

      <div className="flex flex-col justify-between bg-background px-4 py-6 sm:px-10 sm:py-8">
        <div className="flex items-center justify-between">
          <BrandLogo showTagline />
          <ThemeToggle />
        </div>
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto my-6 w-full max-w-md rounded-2xl border border-border/80 bg-card p-5 shadow-soft focus:outline-none sm:p-8"
        >
          {children}
        </main>
        <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-muted-foreground">
          <Link href="/privacy" className="hover:text-foreground">
            Privacy Policy
          </Link>
          <Link href="/terms" className="hover:text-foreground">
            Terms of Service
          </Link>
          <Link href="/contact" className="hover:text-foreground">
            Support
          </Link>
        </div>
      </div>
    </div>
  );
}
