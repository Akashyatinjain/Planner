"use client";

import Link from "next/link";

export default function GlobalErrorBoundary({ error, reset }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center text-slate-900">
        <main className="max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold">Application Error</h1>
          <p role="alert" className="text-sm text-slate-600">
            TripCraft AI encountered a critical error while rendering the page.
            {error?.digest ? ` (Ref: ${error.digest})` : ""}
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => reset?.()}
              className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
            >
              Retry
            </button>
            <Link
              href="/"
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-100"
            >
              Home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
