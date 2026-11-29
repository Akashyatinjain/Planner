import Link from "next/link";
import { Compass, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[75vh] flex-col items-center justify-center px-4 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-primary dark:bg-emerald-950/60">
        <Compass className="h-8 w-8" />
      </div>
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">404 Error</p>
      <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
        Off the charted route
      </h1>
      <p className="mt-3 max-w-md text-sm text-muted-foreground">
        The page you are looking for does not exist or may have been moved. Let&apos;s bring you
        back to familiar territory.
      </p>
      <div className="mt-7 flex w-full max-w-xs flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row">
        <Button asChild className="w-full sm:w-auto">
          <Link href="/" className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </Button>
        <Button variant="outline" asChild className="w-full sm:w-auto">
          <Link href="/explore">Explore Destinations</Link>
        </Button>
      </div>
    </div>
  );
}
