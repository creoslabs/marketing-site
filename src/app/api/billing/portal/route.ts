import { NextResponse } from "next/server";
import { requireOrg } from "@/lib/signal/org";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, portalConfiguration } from "@/lib/billing/stripe";
import { billingOpenTo } from "@/lib/billing/access";
import { loadAccountBilling, returnBase } from "@/lib/billing/account";

// Owner only: open Stripe's Customer Portal for this account (card, invoices, billing details, plan changes, cancelling) and answer with its
// address. Anything changed there comes back through the webhook.
export async function POST(request: Request) {
  const auth = await requireOrg("owner");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Create an organisation first." }, { status: 400 });

  const stripe = billingOpenTo(auth.user.email) ? getStripe() : null;
  if (!stripe) return NextResponse.json({ error: "Online payment isn't switched on yet." }, { status: 503 });

  const billing = await loadAccountBilling(createAdminClient(), auth.org.id);
  if (!billing?.customerId) return NextResponse.json({ error: "There's nothing to manage yet. Choose a plan first." }, { status: 409 });

  const session = await stripe.billingPortal.sessions.create({
    customer: billing.customerId,
    return_url: `${returnBase(request)}/workspace/billing`,
    configuration: portalConfiguration(),
  });
  return NextResponse.json({ url: session.url });
}
