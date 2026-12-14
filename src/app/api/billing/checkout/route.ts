import { NextResponse } from "next/server";
import { requireOrg } from "@/lib/signal/org";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { automaticTax, getStripe } from "@/lib/billing/stripe";
import { isPaidPlan } from "@/lib/billing/plans";
import { findPlanPrice } from "@/lib/billing/prices";
import { isLiveStatus } from "@/lib/billing/sync";
import { canPayOnline, loadAccountBilling, returnBase } from "@/lib/billing/account";

// Owner only: start a Stripe Checkout for a Signal plan and answer with the page to send them to. The plan itself changes when Stripe confirms
// payment (the webhook, or the Billing page reading the finished session), never here.
export async function POST(request: Request) {
  const auth = await requireOrg("owner");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Create an organisation before subscribing." }, { status: 400 });
  const org = auth.org;

  const notOn = () => NextResponse.json({ error: "Online payment isn't switched on for your organisation. Email hello@creos-labs.com to change your plan." }, { status: 503 });
  const stripe = getStripe();
  if (!stripe) return notOn();

  const body = await request.json().catch(() => null);
  const plan = body?.plan;
  if (!isPaidPlan(plan)) return NextResponse.json({ error: "Choose Brand, Agency or Agency Pro." }, { status: 400 });

  const admin = createAdminClient();
  const [billing, entitlements] = await Promise.all([loadAccountBilling(admin, org.id), getOrgEntitlements(org.id)]);
  if (!billing) return NextResponse.json({ error: "Billing isn't set up on our side yet. Email hello@creos-labs.com to change your plan." }, { status: 503 });
  if (!canPayOnline(billing, auth.user.email)) return notOn();
  if (billing.plan === "enterprise" || entitlements.overridden) {
    return NextResponse.json({ error: "Your organisation has a custom arrangement. Email hello@creos-labs.com to change it." }, { status: 409 });
  }
  if (billing.subscriptionId && isLiveStatus(billing.status)) {
    return NextResponse.json({ error: "You already have a subscription. Use Manage subscription to change plan." }, { status: 409 });
  }

  const price = await findPlanPrice(stripe, plan);
  if (!price) {
    console.error(`[billing] no Stripe price for ${plan}: give its product the metadata signal_plan=${plan} (or its price the lookup key), see docs/billing-stripe.md`);
    return NextResponse.json({ error: "That plan can't be bought online just now. Email hello@creos-labs.com and we'll sort it out." }, { status: 503 });
  }

  // One Stripe customer per account, made the first time an owner gets here. The idempotency key stops a double click making two.
  let customerId = billing.customerId;
  if (!customerId) {
    const customer = await stripe.customers.create(
      { email: auth.user.email ?? undefined, name: org.name, metadata: { org_id: org.id } },
      { idempotencyKey: `signal-customer-${org.id}` },
    );
    const { data: saved } = await admin.from("organisations").update({ stripe_customer_id: customer.id }).eq("id", org.id).is("stripe_customer_id", null).select("stripe_customer_id");
    if (saved && saved.length > 0) customerId = customer.id;
    else customerId = (await loadAccountBilling(admin, org.id))?.customerId ?? customer.id;
  }

  const base = returnBase(request);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: org.id,
    line_items: [{ price: price.id, quantity: 1 }],
    allow_promotion_codes: true,
    billing_address_collection: "required",
    customer_update: { address: "auto", name: "auto" },
    tax_id_collection: { enabled: true },
    automatic_tax: { enabled: automaticTax() },
    metadata: { org_id: org.id, plan },
    subscription_data: { metadata: { org_id: org.id, plan, started_by: auth.user.id } },
    success_url: `${base}/workspace/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/workspace/billing?checkout=cancelled`,
  });
  if (!session.url) return NextResponse.json({ error: "Stripe didn't return a checkout page. Try again." }, { status: 502 });
  return NextResponse.json({ url: session.url });
}
