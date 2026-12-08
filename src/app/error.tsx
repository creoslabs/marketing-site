"use client";

import { useEffect } from "react";
import Link from "next/link";
import posthog from "posthog-js";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import { LiquidButton } from "@/components/ui/button";

// Public-site fallback: a page threw while rendering. Keeps the nav and footer
// so the visitor can retry or head home.
export default function SiteError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    posthog.captureException(error);
  }, [error]);

  return (
    <>
      <Nav />
      <main className="relative flex flex-1 items-center justify-center overflow-hidden px-6 py-32 text-center">
        <div className="pointer-events-none absolute top-1/3 left-1/2 h-[36rem] w-[36rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/10 blur-[140px]" />

        <div className="relative">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent-blue">Error</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">Something went wrong.</h1>
          <p className="mx-auto mt-4 max-w-md text-muted">This page couldn&apos;t load. It&apos;s usually temporary, so trying again often fixes it.</p>

          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <LiquidButton size="xl" className="rounded-full" onClick={() => retry()}>
              Try again
            </LiquidButton>
            <LiquidButton asChild size="xl" className="rounded-full">
              <Link href="/">Back to home</Link>
            </LiquidButton>
          </div>
          {error.digest && <p className="mt-8 text-xs text-muted">Reference · {error.digest}</p>}
        </div>
      </main>
      <Footer />
    </>
  );
}
