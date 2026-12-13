import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/billing/stripe";
import { syncSubscription } from "@/lib/billing/sync-server";

// Stripe's webhook. Every event that can change a subscription leads to the same thing: re-read that subscription from Stripe and copy it
// onto its account (src/lib/billing/sync.ts decides the plan). Doing it from Stripe's current state, not the event's copy, makes late,
// repeated and out-of-order deliveries harmless.
//
// Authenticated by Stripe's signature (STRIPE_WEBHOOK_SECRET), not a session: Stripe sends no Origin header, so the proxy's cross-site check
// lets it through, and /api is outside the signed-in routes. Answers 500 when saving fails so Stripe retries.
//
// Subscribe the endpoint to: checkout.session.completed, customer.subscription.created, customer.subscription.updated,
// customer.subscription.deleted, customer.subscription.paused, customer.subscription.resumed.

function subscriptionIdOf(event: Stripe.Event): string | null {
  const object = event.data.object as { object?: string; id?: string; subscription?: string | { id: string } | null };
  if (object.object === "subscription") return object.id ?? null;
  if (object.object === "checkout.session") {
    const sub = object.subscription;
    return typeof sub === "string" ? sub : (sub?.id ?? null);
  }
  return null;
}

export async function POST(request: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!stripe || !secret) {
    console.error("[billing] webhook called but STRIPE_SECRET_KEY or STRIPE_WEBHOOK_SECRET is not set");
    return NextResponse.json({ error: "Not configured." }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  const payload = await request.text();

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(payload, signature, secret);
  } catch {
    return NextResponse.json({ error: "Bad signature." }, { status: 400 });
  }

  const subscriptionId = subscriptionIdOf(event);
  if (!subscriptionId) return NextResponse.json({ received: true, ignored: event.type });

  try {
    const result = await syncSubscription(stripe, createAdminClient(), subscriptionId);
    if (result.decision.kind === "ignore") console.info(`[billing] ${event.type} ${event.id}: ignored (${result.decision.reason})`);
    return NextResponse.json({ received: true });
  } catch (err) {
    console.error(`[billing] ${event.type} ${event.id} failed:`, err);
    return NextResponse.json({ error: "Couldn't process the event." }, { status: 500 });
  }
}
