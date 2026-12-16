import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain, PageHeader } from "@/components/app/ui";
import { OpportunityView } from "@/app/signal/opportunities/opportunity-view";
import { ClassifyPanel } from "@/app/signal/opportunities/classify-panel";
import type { Asset } from "@/app/signal/data";
import { SignalFrame } from "../signal-frame";
import { fixtureAssets } from "../signal-fixture";

export const metadata: Metadata = { title: "Opportunities fixture", robots: { index: false, follow: false } };

// A skewed mix like a real workspace: one combination made often, a few others once or twice, and many never tried.
const PAIRS: [string, string][] = [
  ["product_benefits", "product_led_static"], ["social_proof", "testimonial"], ["price_value", "text_led_static"], ["problem_solution", "ugc"],
  ["product_benefits", "product_led_static"], ["social_proof", "testimonial"], ["product_benefits", "testimonial"], ["problem_solution", "ugc"],
  ["product_benefits", "product_led_static"], ["social_proof", "testimonial"], ["price_value", "product_led_static"], ["product_benefits", "ugc"],
  ["product_benefits", "product_led_static"], ["social_proof", "ugc"], ["product_benefits", "testimonial"], ["problem_solution", "testimonial"],
];

// Creative opportunities on made-up labels, inside the real shell: /qa/opportunities?state=ready|sparse|empty (+ &classify=1 for the classify panel, &classify=mixed for every gap state).
// Development only: 404 in production.
export default async function OpportunitiesFixture({ searchParams }: { searchParams: Promise<{ state?: string; classify?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state = "ready", classify } = await searchParams;
  const base = fixtureAssets();
  const label = (i: number, a: Asset): Asset => ({
    ...a,
    id: `op-${i}`,
    classification: { messagingAngle: { value: PAIRS[i][0], source: "inferred" }, visualFormat: { value: PAIRS[i][1], source: "inferred" } },
  });
  const many = PAIRS.map((_, i) => label(i, base[i % base.length]));
  const assets = state === "empty" ? [] : state === "sparse" ? many.slice(0, 4) : many;
  return (
    <SignalFrame>
      <AppMain>
        <PageHeader eyebrow="Solace Skincare" line1="Creative opportunities" sub="Which messaging angles and creative formats this workspace has used, and where it has not. A gap is a hypothesis to test, not a finding." />
        {classify && <ClassifyPanel items={[{ id: "a", title: "Fixture testimonial 16x9", gap: "earlier" }, { id: "b", title: "Fixture offer cut 02", gap: classify === "mixed" ? "missing" : "earlier" }, ...(classify === "mixed" ? [{ id: "c", title: "Fixture still 03", gap: "partial" as const }, { id: "d", title: "Fixture still 04", gap: "partial_checked" as const }] : [])]} limit={25} canEdit />}
        <OpportunityView assets={assets} />
      </AppMain>
    </SignalFrame>
  );
}
