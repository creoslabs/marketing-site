import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BillingScreen } from "@/app/workspace/billing/billing-screen";
import type { BillingOnline } from "@/lib/billing/view";
import type { Allowance } from "@/lib/signal/usage";
import { WorkspaceFrame } from "../workspace-frame";

export const metadata: Metadata = { title: "Billing fixture", robots: { index: false, follow: false } };

// Module-level so render stays pure.
const inDays = (d: number) => new Date(Date.now() + d * 86400000).toISOString();

const allowanceFor = (plan: Allowance["plan"], limit: number, used: number): Allowance => ({ plan, limit, unlimited: false, used, remaining: limit - used, resetsOn: inDays(20), fraction: used / limit, state: used / limit >= 0.8 ? "warning" : "ok" });

const subscribed: BillingOnline = {
  canManage: true,
  canSubscribe: false,
  hasCustomer: true,
  status: "active",
  live: true,
  pastDue: false,
  lapsed: false,
  periodEnd: inDays(18),
  cancelAt: null,
  card: { brand: "visa", last4: "4242", expMonth: 8, expYear: 2028 },
  details: { name: "Northline Studio Pty Ltd", email: "accounts@northline.co", taxId: "51 824 753 556" },
  invoices: [
    { id: "in_2", date: inDays(-12), amount: "A$149.00", status: "paid", url: "#" },
    { id: "in_1", date: inDays(-42), amount: "A$149.00", status: "paid", url: "#" },
  ],
  checkout: null,
};

const notSubscribed: BillingOnline = { ...subscribed, canSubscribe: true, hasCustomer: false, status: null, live: false, periodEnd: null, card: null, details: null, invoices: [] };

// Online (Stripe) states, by ?state=:
//   choose       trial account, owner, no subscription yet: the plan list with Subscribe buttons
//   subscribed   Agency, paid by card, with invoices        success    just back from Checkout
//   changed      just back from switching plan in the portal
//   cancelling   set to end at the period's end             pastdue    the last payment failed
//   lapsed       subscription ended, back on trial limits   member     a non-owner looking at a subscribed account
const ONLINE: Record<string, { allowance: Allowance; online: BillingOnline }> = {
  choose: { allowance: allowanceFor("trial", 10, 3), online: notSubscribed },
  subscribed: { allowance: allowanceFor("agency", 400, 61), online: subscribed },
  success: { allowance: allowanceFor("agency", 400, 0), online: { ...subscribed, checkout: "success", invoices: subscribed.invoices.slice(0, 1) } },
  changed: { allowance: allowanceFor("agency_pro", 1000, 61), online: { ...subscribed, checkout: "changed" } },
  cancelling: { allowance: allowanceFor("agency", 400, 61), online: { ...subscribed, cancelAt: inDays(18) } },
  pastdue: { allowance: allowanceFor("agency", 400, 61), online: { ...subscribed, status: "past_due", pastDue: true, invoices: [{ id: "in_3", date: inDays(-2), amount: "A$149.00", status: "open", url: "#" }, ...subscribed.invoices] } },
  lapsed: { allowance: allowanceFor("trial", 10, 0), online: { ...subscribed, status: "canceled", live: false, lapsed: true, canSubscribe: true, periodEnd: null, card: null } },
  member: { allowance: allowanceFor("agency", 400, 61), online: { ...subscribed, canManage: false } },
};

// Billing on made-up data inside the real workspace shell, with no session or database. Online payment off: ?state=ready|customer|none|custom.
// Online payment on: the states above. state=customer shows Outlier as coming soon (what people who are not allowed in see).
// Development only: 404 in production.
export default async function BillingFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state = "ready" } = await searchParams;
  const onlineState = ONLINE[state];
  if (onlineState) {
    return (
      <WorkspaceFrame>
        <BillingScreen orgName="Northline Studio" billedTo="Alex Morgan" email="alex@northline.co" allowance={onlineState.allowance} custom={false} showOutlier online={onlineState.online} />
      </WorkspaceFrame>
    );
  }
  const allowance = state === "none" ? null : { plan: "agency_pro" as const, limit: 1000, unlimited: false, used: 5, remaining: 995, resetsOn: inDays(20), fraction: 0.005, state: "ok" as const };
  return (
    <WorkspaceFrame>
      <BillingScreen orgName="Northline Studio" billedTo="Alex Morgan" email="alex@northline.co" allowance={allowance} custom={state === "custom"} showOutlier={state !== "customer"} />
    </WorkspaceFrame>
  );
}
