import "server-only";
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isOrgPlan } from "@/app/signal/report-branding";
import { track } from "@/lib/analytics";
import { decideSync, type SubscriptionSnapshot, type SyncDecision } from "./sync";
import { PLAN_METADATA_KEY } from "./plans";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function snapshotOf(sub: Stripe.Subscription): SubscriptionSnapshot {
  const item = sub.items.data[0];
  const price = item?.price;
  const product = price && typeof price.product === "object" && !("deleted" in price.product && price.product.deleted) ? (price.product as Stripe.Product) : null;
  return {
    id: sub.id,
    customerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    status: sub.status,
    priceId: price?.id ?? null,
    lookupKey: price?.lookup_key ?? null,
    productPlan: product?.metadata?.[PLAN_METADATA_KEY] ?? null,
    periodEnd: item?.current_period_end ?? null,
    cancelAt: sub.cancel_at,
    cancelAtPeriodEnd: sub.cancel_at_period_end,
  };
}

type OrgRow = { id: string; plan: unknown; stripe_subscription_id: string | null; subscription_status: string | null };

// The account a subscription belongs to: the org id Checkout stamped on it, else whichever account holds its customer.
async function findOrg(admin: Db, sub: Stripe.Subscription, customerId: string): Promise<OrgRow | null> {
  const columns = "id, plan, stripe_subscription_id, subscription_status";
  const stamped = sub.metadata?.org_id;
  if (stamped && UUID.test(stamped)) {
    const { data } = await admin.from("organisations").select(columns).eq("id", stamped).maybeSingle<OrgRow>();
    if (data) return data;
  }
  const { data } = await admin.from("organisations").select(columns).eq("stripe_customer_id", customerId).maybeSingle<OrgRow>();
  return data ?? null;
}

export type SyncResult = { orgId: string | null; decision: SyncDecision | { kind: "ignore"; reason: string } };

// Re-reads a subscription from Stripe and copies its state onto the account. Safe to run any number of times for the same subscription.
// `userId` is who to credit a new subscription to in analytics, when known (the owner returning from Checkout).
export async function syncSubscription(stripe: Stripe, admin: Db, subscriptionId: string, userId?: string): Promise<SyncResult> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId, { expand: ["items.data.price.product"] });
  const snap = snapshotOf(sub);
  const org = await findOrg(admin, sub, snap.customerId);
  if (!org) {
    console.error(`[billing] no account for subscription ${sub.id} (customer ${snap.customerId})`);
    return { orgId: null, decision: { kind: "ignore", reason: "no account" } };
  }

  const decision = decideSync(
    { plan: isOrgPlan(org.plan) ? org.plan : "brand", stripeSubscriptionId: org.stripe_subscription_id, subscriptionStatus: org.subscription_status },
    snap,
  );
  if (decision.kind === "ignore") return { orgId: org.id, decision };
  if (decision.unknownPrice) console.error(`[billing] subscription ${sub.id} is on price ${snap.priceId} (lookup key ${snap.lookupKey ?? "none"}), which isn't a Signal plan: plan left as it was`);

  const { error } = await admin.from("organisations").update(decision.updates).eq("id", org.id);
  if (error) throw new Error(`Couldn't save subscription ${sub.id} to account ${org.id}: ${error.message}`);

  if (decision.started) {
    const credited = userId ?? sub.metadata?.started_by;
    if (credited && UUID.test(credited)) {
      track({ event: "subscription_started", userId: credited, orgId: org.id, properties: { plan: decision.updates.plan ?? "unknown" }, dedupe: [sub.id] });
    }
  }
  return { orgId: org.id, decision };
}
