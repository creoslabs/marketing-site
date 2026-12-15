import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BenchmarksScreen } from "@/app/signal/benchmarks/benchmarks-screen";
import { SignalFrame } from "../signal-frame";
import { fixtureAssets } from "../signal-fixture";
import { scoredOnly } from "@/lib/signal/completeness";

export const metadata: Metadata = { title: "Benchmarks fixture", robots: { index: false, follow: false } };

// Benchmarks on made-up figures inside the real shell: /qa/benchmarks?state=ready|empty. Development only: 404 in production.
export default async function BenchmarksFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state = "ready" } = await searchParams;
  const all = state === "empty" ? [] : scoredOnly(fixtureAssets());
  const stat = all.filter((a) => a.format === "static");
  const vid = all.filter((a) => a.format === "video");
  return (
    <SignalFrame>
      <BenchmarksScreen
        context="Solace Skincare"
        formats={[
          { title: "Static", format: "static", assets: stat, median: 71, platformMedians: [], trend: stat.length ? 4 : null },
          { title: "Video", format: "video", assets: vid, median: 76, platformMedians: [], trend: vid.length ? -3 : null },
        ]}
        failureThemes={state === "empty" ? [] : [{ name: "text_legibility", tier: 2, count: 4 }, { name: "cta_visibility", tier: 1, count: 3 }]}
        recurringPasses={state === "empty" ? [] : [{ name: "product_visible", tier: 1, count: 6 }]}
        failureStreaks={state === "empty" ? [] : [{ name: "cta_visibility", tier: 1, streak: 3 }]}
      />
    </SignalFrame>
  );
}
