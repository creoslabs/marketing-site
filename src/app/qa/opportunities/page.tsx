import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain, PageHeader } from "@/components/app/ui";
import { OpportunityView } from "@/app/signal/opportunities/opportunity-view";
import { ClassifyPanel } from "@/app/signal/opportunities/classify-panel";
import type { Asset } from "@/app/signal/data";
import { SignalFrame } from "../signal-frame";
import { fixtureAssets } from "../signal-fixture";

export const metadata: Metadata = { title: "Opportunities fixture", robots: { index: false, follow: false } };

const ANGLES = ["social_proof", "price_value", "problem_solution", "quality"];
const FORMATS = ["testimonial", "ugc", "product_demo"];

// Creative opportunities on made-up labels, inside the real shell: /qa/opportunities?state=ready|sparse|empty (+ &classify=1 for the classify panel).
// Development only: 404 in production.
export default async function OpportunitiesFixture({ searchParams }: { searchParams: Promise<{ state?: string; classify?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state = "ready", classify } = await searchParams;
  const base = fixtureAssets();
  const label = (i: number, a: Asset): Asset => ({
    ...a,
    id: `op-${i}`,
    classification: { messagingAngle: { value: ANGLES[i % ANGLES.length], source: "inferred" }, visualFormat: { value: FORMATS[(i * 7 + (i > 9 ? 1 : 0)) % FORMATS.length], source: "inferred" } },
  });
  const many = Array.from({ length: 16 }, (_, i) => label(i, base[i % base.length]));
  const assets = state === "empty" ? [] : state === "sparse" ? many.slice(0, 4) : many;
  return (
    <SignalFrame>
      <AppMain>
        <PageHeader eyebrow="Solace Skincare" line1="Creative opportunities" sub="Which messaging angles and creative formats this workspace has used, and where it has not. A gap is a hypothesis to test, not a finding." />
        {classify && <ClassifyPanel items={[{ id: "a", title: "Fixture testimonial 16x9" }, { id: "b", title: "Fixture offer cut 02" }]} limit={25} canEdit />}
        <OpportunityView assets={assets} />
      </AppMain>
    </SignalFrame>
  );
}
