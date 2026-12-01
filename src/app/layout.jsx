import {
  DM_Sans,
  Cormorant_Garamond,
  Yatra_One,
  Noto_Sans_Devanagari,
} from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-editorial",
  display: "swap",
});

const yatraOne = Yatra_One({
  subsets: ["devanagari", "latin"],
  weight: ["400"],
  variable: "--font-hindi",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hindi-sans",
  display: "swap",
});

export const metadata = {
  title: {
    default: "TripCraft AI — सफ़र | India Heritage Travel Journal & Planner",
    template: "%s | TripCraft AI",
  },
  description:
    "चलो, भारत घूमते हैं। An immersive Indian heritage travel diary paired with route optimization, minor-unit expense splitting, and AI journey planning.",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${dmSans.variable} ${cormorant.variable} ${yatraOne.variable} ${notoDevanagari.variable}`}
    >
      <body className="min-h-screen bg-background bg-paper-grain font-sans text-foreground">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
        >
          Skip to main content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
