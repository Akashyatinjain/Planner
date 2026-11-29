export const metadata = {
  title: "Privacy Policy",
  description: "How TripCraft AI collects, stores, and protects your travel planning data.",
};

export default function PrivacyPage() {
  return (
    <div className="container max-w-3xl py-14 sm:py-20 space-y-6">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Privacy Policy</h1>
      <p className="text-sm text-muted-foreground">Last updated: November 2026</p>

      <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
        <h2 className="font-display text-lg font-semibold text-foreground">1. Information We Store</h2>
        <p>
          TripCraft AI stores the account details you provide (name, email, hashed password or OAuth
          provider identifier), travel preferences, trip itineraries, budgets, uploaded documents,
          and group collaboration logs needed to operate the service.
        </p>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
        <h2 className="font-display text-lg font-semibold text-foreground">2. External Service Processing</h2>
        <p>
          To generate itineraries, fetch weather, geocode locations, and optimize routes, relevant
          non-secret trip parameters (such as destination names, dates, and interests) are sent
          from our server to configured providers (Gemini/OpenAI, Geoapify, OpenRouteService, and
          OpenWeather). Private API keys remain exclusively on the server.
        </p>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
        <h2 className="font-display text-lg font-semibold text-foreground">3. Your Rights &amp; Controls</h2>
        <p>
          You can update preferences, export a complete JSON copy of your personal data from Settings,
          revoke read-only shared itinerary links, or permanently delete your account and cascading
          records at any time.
        </p>
      </section>
    </div>
  );
}
