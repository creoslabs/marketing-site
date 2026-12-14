import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { requireOrg } from "@/lib/signal/org";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, portalConfiguration } from "@/lib/billing/stripe";
import { canPayOnline, loadAccountBilling, returnBase } from "@/lib/billing/account";
import { isPaidPlan } from "@/lib/billing/plans";
import { PLAN_LABEL } from "@/app/signal/report-branding";
import { findPlanPrice } from "@/lib/billing/prices";
import { isLiveStatus } from "@/lib/billing/sync";

// Owner only: open Stripe's Customer Portal for this account (card, invoices, billing details, plan changes, cancelling) and answer with its
// address. Anything changed there comes back through the webhook.
//
// With { plan }, it opens the portal's confirmation page for switching the live subscription to that plan (price, proration, Confirm).
// Stripe only allows prices listed in the portal's plan-switching settings; if the plan isn't there, the ordinary portal opens instead, where
// the owner can still change plan if switching is on at all.
export async function POST(request: Request) {
  const auth = await requireOrg("owner");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Create an organisation first." }, { status: 400 });

  const stripe = getStripe();
  const billing = stripe ? await loadAccountBilling(createAdminClient(), auth.org.id) : null;
  if (!stripe || (billing && !canPayOnline(billing, auth.user.email))) return NextResponse.json({ error: "Online payment isn't switched on for your organisation." }, { status: 503 });
  if (!billing?.customerId) return NextResponse.json({ error: "There's nothing to manage yet. Choose a plan first." }, { status: 409 });

  const base = returnBase(request);
  const body = await request.json().catch(() => null);
  const plan = body?.plan;

  let flow: Stripe.BillingPortal.SessionCreateParams.FlowData | undefined;
  if (plan !== undefined) {
    if (!isPaidPlan(plan)) return NextResponse.json({ error: "Choose Brand, Agency or Agency Pro." }, { status: 400 });
    if (!billing.subscriptionId || !isLiveStatus(billing.status)) return NextResponse.json({ error: "There's no subscription to change. Choose a plan to subscribe." }, { status: 409 });
    const [subscription, price] = await Promise.all([stripe.subscriptions.retrieve(billing.subscriptionId), findPlanPrice(stripe, plan)]);
    const item = subscription.items.data[0];
    if (!price || !item) return NextResponse.json({ error: "That plan can't be switched to online just now. Email hello@creos-labs.com and we'll sort it out." }, { status: 503 });
    if (item.price.id === price.id) return NextResponse.json({ error: `You're already on ${PLAN_LABEL[plan]}.` }, { status: 409 });
    flow = {
      type: "subscription_update_confirm",
      subscription_update_confirm: { subscription: subscription.id, items: [{ id: item.id, price: price.id, quantity: 1 }] },
      after_completion: { type: "redirect", redirect: { return_url: `${base}/workspace/billing?changed=1` } },
    };
  }

  const params: Stripe.BillingPortal.SessionCreateParams = { customer: billing.customerId, return_url: `${base}/workspace/billing`, configuration: portalConfiguration() };
  try {
    const session = await stripe.billingPortal.sessions.create(flow ? { ...params, flow_data: flow } : params);
    return NextResponse.json({ url: session.url });
  } catch (err) {
    if (!flow) throw err;
    // Most often: plan switching isn't on in the portal settings, or this plan's price isn't listed there.
    console.error(`[billing] couldn't open the plan-change confirmation for ${plan}; opening the portal instead:`, err instanceof Error ? err.message : err);
    const session = await stripe.billingPortal.sessions.create(params);
    return NextResponse.json({ url: session.url });
  }
}
