import type { OrgPlan } from "@/app/signal/report-branding";
import { LAPSED_PLAN, planForPrice } from "./plans";

// How a Stripe subscription's state becomes the account's plan. Pure, so every case can be tested without Stripe or a database.
//
// The webhook always re-reads the subscription from Stripe before calling this, so events that arrive late or twice converge on Stripe's
// current state rather than replaying an old one.
//
//   active, trialing, past_due        the plan the price is for. past_due keeps it while Stripe retries the card.
//   canceled, unpaid, incomplete_expired, paused
//                                     the subscription has ended or isn't being paid: the account drops to the trial plan's limits.
//   incomplete                        Checkout hasn't finished paying the first invoice: recorded, the plan is left alone.
//
// Guards: an Enterprise plan is never changed here (it is set per customer, by hand). An event about a subscription that isn't the account's
// current one is ignored unless that subscription is live, in which case it becomes the current one (the owner subscribed again).

export type SubscriptionSnapshot = {
  id: string;
  customerId: string;
  status: string;
  priceId: string | null;
  lookupKey: string | null;
  // The price's product's signal_plan metadata, when set.
  productPlan: string | null;
  // Seconds since the epoch, as Stripe gives them.
  periodEnd: number | null;
  cancelAt: number | null;
  cancelAtPeriodEnd: boolean;
};

export type OrgBillingState = {
  plan: OrgPlan;
  stripeSubscriptionId: string | null;
  subscriptionStatus: string | null;
};

export type BillingColumns = {
  stripe_customer_id: string;
  stripe_subscription_id: string;
  subscription_status: string;
  stripe_price_id: string | null;
  current_period_end: string | null;
  subscription_cancel_at: string | null;
  billing_synced_at: string;
  plan?: OrgPlan;
};

export type SyncDecision =
  | { kind: "ignore"; reason: string }
  | { kind: "update"; updates: BillingColumns; started: boolean; ended: boolean; unknownPrice: boolean };

const LIVE = new Set(["active", "trialing", "past_due"]);
const ENDED = new Set(["canceled", "unpaid", "incomplete_expired", "paused"]);

export const isLiveStatus = (status: string | null | undefined) => !!status && LIVE.has(status);

const iso = (seconds: number | null) => (typeof seconds === "number" ? new Date(seconds * 1000).toISOString() : null);

export function decideSync(org: OrgBillingState, sub: SubscriptionSnapshot, now = new Date()): SyncDecision {
  const live = LIVE.has(sub.status);
  const ended = ENDED.has(sub.status);
  const isCurrent = org.stripeSubscriptionId === null || org.stripeSubscriptionId === sub.id;
  if (!isCurrent && !live) return { kind: "ignore", reason: `subscription ${sub.id} is not the account's current one and is ${sub.status}` };

  // Stripe reports a cancellation scheduled for the period's end either way, depending on how it was made.
  const cancelAt = sub.cancelAt ?? (sub.cancelAtPeriodEnd ? sub.periodEnd : null);
  const updates: BillingColumns = {
    stripe_customer_id: sub.customerId,
    stripe_subscription_id: sub.id,
    subscription_status: sub.status,
    stripe_price_id: sub.priceId,
    current_period_end: iso(sub.periodEnd),
    subscription_cancel_at: ended ? null : iso(cancelAt),
    billing_synced_at: now.toISOString(),
  };

  const paid = planForPrice(sub.lookupKey, sub.productPlan);
  const unknownPrice = live && paid === null;
  if (org.plan !== "enterprise") {
    if (live && paid) updates.plan = paid;
    else if (ended) updates.plan = LAPSED_PLAN;
  }

  const wasLive = isCurrent && isLiveStatus(org.subscriptionStatus);
  return { kind: "update", updates, started: live && !wasLive, ended: ended && isCurrent && isLiveStatus(org.subscriptionStatus), unknownPrice };
}
