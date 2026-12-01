import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

export function PublicFooter() {
  return (
    <footer className="relative border-t border-border bg-card">
      <div className="ajrakh-divider opacity-80" aria-hidden="true" />
      <div className="container py-12 sm:py-14">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <BrandLogo showTagline />
            <p className="font-hindi text-lg text-primary">अपनी राह, अपनी कहानी।</p>
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              A handcrafted Indian travel journal paired with grounded route optimization,
              minor-unit expense splitting, and Safar Sathi AI guidance.
            </p>
          </div>

          <div>
            <h3 className="font-editorial text-base font-bold text-foreground">Destinations</h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/explore" className="hover:text-primary">
                  Explore India
                </Link>
              </li>
              <li>
                <Link href="/destinations/jaipur-rajasthan" className="hover:text-primary">
                  Rajasthan — Land of Kings
                </Link>
              </li>
              <li>
                <Link href="/destinations/manali-himachal-pradesh" className="hover:text-primary">
                  Himachal &amp; Himalayas
                </Link>
              </li>
              <li>
                <Link href="/destinations/munnar-kerala" className="hover:text-primary">
                  Kerala Backwaters
                </Link>
              </li>
              <li>
                <Link href="/destinations/north-goa" className="hover:text-primary">
                  Goa Coastline
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-editorial text-base font-bold text-foreground">Travel Diary</h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/trips/new" className="hover:text-primary">
                  Plan a Journey
                </Link>
              </li>
              <li>
                <Link href="/features" className="hover:text-primary">
                  How It Works
                </Link>
              </li>
              <li>
                <Link href="/assistant" className="hover:text-primary">
                  Safar Sathi AI
                </Link>
              </li>
              <li>
                <Link href="/download" className="hover:text-primary">
                  Download &amp; Install App
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-primary">
                  About Us
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-editorial text-base font-bold text-foreground">Trust &amp; Policies</h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/contact" className="hover:text-primary">
                  Contact &amp; Support
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-primary">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-primary">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link href="/#faq" className="hover:text-primary">
                  Travel FAQ
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-dashed border-border pt-6 text-xs text-muted-foreground sm:flex-row">
          <p>&copy; {new Date().getFullYear()} TripCraft AI · सफ़र. All rights reserved.</p>
          <p className="text-center sm:text-right">
            Editorial gouache illustrations paired with verified route &amp; minor-unit budget tools.
          </p>
        </div>
      </div>
    </footer>
  );
}
