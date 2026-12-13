import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isOrgPlan, type OrgPlan } from "@/app/signal/report-branding";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

// An account's billing state as stored by the webhook (migration 0044). Null when the columns don't exist yet (before 0044), so the Billing
// page and the routes can tell "not set up" from "not subscribed".
export type AccountBilling = {
  plan: OrgPlan;
  customerId: string | null;
  subscriptionId: string | null;
  status: string | null;
  priceId: string | null;
  periodEnd: string | null;
  cancelAt: string | null;
};

type Row = {
  plan: unknown;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  subscription_status: string | null;
  stripe_price_id: string | null;
  current_period_end: string | null;
  subscription_cancel_at: string | null;
};

export async function loadAccountBilling(admin: Db, orgId: string): Promise<AccountBilling | null> {
  const { data, error } = await admin
    .from("organisations")
    .select("plan, stripe_customer_id, stripe_subscription_id, subscription_status, stripe_price_id, current_period_end, subscription_cancel_at")
    .eq("id", orgId)
    .maybeSingle<Row>();
  if (error || !data) return null;
  return {
    plan: isOrgPlan(data.plan) ? data.plan : "brand",
    customerId: data.stripe_customer_id,
    subscriptionId: data.stripe_subscription_id,
    status: data.subscription_status,
    priceId: data.stripe_price_id,
    periodEnd: data.current_period_end,
    cancelAt: data.subscription_cancel_at,
  };
}

// Where Stripe should send the owner back to: the site's own address when configured, else the address the request came in on.
export function returnBase(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (configured && /^https?:\/\//.test(configured)) return configured;
  return new URL(request.url).origin;
}
