import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BillingScreen } from "@/app/workspace/billing/billing-screen";
import { WorkspaceFrame } from "../workspace-frame";

export const metadata: Metadata = { title: "Billing fixture", robots: { index: false, follow: false } };

// Module-level so render stays pure.
const inDays = (d: number) => new Date(Date.now() + d * 86400000).toISOString();

// Billing on made-up data inside the real workspace shell, with no session or database: /qa/billing?state=ready|customer|none|custom.
// state=customer shows Outlier as coming soon (what people who are not allowed in see). Development only: 404 in production.
export default async function BillingFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state = "ready" } = await searchParams;
  const allowance = state === "none" ? null : { plan: "agency_pro" as const, limit: 1000, unlimited: false, used: 5, remaining: 995, resetsOn: inDays(20), fraction: 0.005, state: "ok" as const };
  return (
    <WorkspaceFrame>
      <BillingScreen orgName="Northline Studio" billedTo="Alex Morgan" email="alex@northline.co" allowance={allowance} custom={state === "custom"} showOutlier={state !== "customer"} />
    </WorkspaceFrame>
  );
}
