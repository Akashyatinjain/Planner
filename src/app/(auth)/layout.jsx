import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { CheckCircle2 } from "lucide-react";

const HIGHLIGHTS = [
  "Generate grounded day-by-day travel diaries with real coordinates & honest cost ranges",
  "Optimize scenic mountain, rail & coastal routes while preserving your favourite stops",
  "Track shared ₹ travel expenses with paisa-exact splitting & clear settlements",
  "Collaborate live with friends, family, and Safar Sathi AI before saving any change",
];

export default function AuthLayout({ children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#293B59] p-10 text-[#FFF9EF] lg:flex">
        <img
          src="/illustrations/auth/heritage-split.webp"
          alt="Hand-painted Rajasthani courtyard jharokha overlooking sunlit mountain road — gouache illustration"
          className="absolute inset-0 h-full w-full object-cover opacity-80"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#181B18]/92 via-[#29241F]/45 to-[#293B59]/50"
          aria-hidden="true"
        />
        <div className="relative z-10 flex items-center justify-between">
          <Link
            href="/"
            className="font-editorial text-2xl font-bold tracking-tight text-[#FFF9EF]"
          >
            TripCraft <span className="text-[#D6AD6B]">AI</span>
          </Link>
          <span className="rounded-full border border-[#F5EBDD]/25 bg-[#29241F]/65 px-3 py-1 text-xs font-medium text-[#F5EBDD] backdrop-blur-xs">
            Vintage Gouache Illustration
          </span>
        </div>

        <div className="relative z-10 max-w-lg space-y-5">
          <p className="font-hindi text-2xl text-[#D6AD6B]">
            हर सफ़र की एक शुरुआत होती है।
          </p>
          <h2 className="font-editorial text-4xl font-bold leading-tight text-[#FFF9EF]">
            Every journey begins somewhere.
          </h2>
          <ul className="space-y-3 text-sm text-[#F5EBDD]/90">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D6AD6B]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-[#F5EBDD]/75">
          सफ़र — Crafted for solo explorers, families, and collaborative Indian travel crews.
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
          className="mx-auto my-6 w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-soft focus:outline-none sm:p-8"
        >
          {children}
        </main>
        <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-muted-foreground">
          <Link href="/privacy" className="hover:text-primary">
            Privacy Policy
          </Link>
          <Link href="/terms" className="hover:text-primary">
            Terms &amp; Conditions
          </Link>
          <Link href="/contact" className="hover:text-primary">
            Support
          </Link>
        </div>
      </div>
    </div>
  );
}
