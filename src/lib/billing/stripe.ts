import "server-only";
import Stripe from "stripe";

// The Stripe client, server-side only. Billing is off until STRIPE_SECRET_KEY is set: the Billing page then keeps saying plans are arranged
// with Creos Labs, and the checkout and portal routes answer 503. Use a test key (sk_test_...) everywhere but production.

let client: Stripe | null | undefined;

export function getStripe(): Stripe | null {
  if (client !== undefined) return client;
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  client = key ? new Stripe(key, { appInfo: { name: "Creos Labs Signal" } }) : null;
  return client;
}

export function billingEnabled(): boolean {
  return !!process.env.STRIPE_SECRET_KEY?.trim();
}

// The Customer Portal configuration to open, when one was made by scripts/stripe-setup.ts. Without it Stripe uses the account's default.
export function portalConfiguration(): string | undefined {
  return process.env.STRIPE_PORTAL_CONFIGURATION?.trim() || undefined;
}

// Charge GST through Stripe Tax. Off unless STRIPE_AUTOMATIC_TAX=on, because Stripe Tax has to be set up (registration, origin address) in
// the Stripe dashboard first. Prices are created tax-exclusive, matching "excluding GST" on the plans page.
export function automaticTax(): boolean {
  return process.env.STRIPE_AUTOMATIC_TAX?.trim().toLowerCase() === "on";
}
