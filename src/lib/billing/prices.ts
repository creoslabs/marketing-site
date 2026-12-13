import "server-only";
import type Stripe from "stripe";
import { PLAN_METADATA_KEY, PRICE_LOOKUP_KEY, type PaidPlan } from "./plans";

// The Stripe price to sell for a plan. First the price carrying the plan's lookup key; failing that, the default price of the active
// product whose metadata names the plan (signal_plan = brand), which is how a product made in the Stripe dashboard is found. Only a
// recurring AUD price is accepted, so a stray one-off price can't be sold as a subscription.
function usable(price: Stripe.Price | null | undefined): price is Stripe.Price {
  return !!price && price.active && price.type === "recurring" && price.currency === "aud";
}

export async function findPlanPrice(stripe: Stripe, plan: PaidPlan): Promise<Stripe.Price | null> {
  const { data: keyed } = await stripe.prices.list({ lookup_keys: [PRICE_LOOKUP_KEY[plan]], active: true, limit: 1 });
  if (usable(keyed[0])) return keyed[0];

  const { data: products } = await stripe.products.list({ active: true, limit: 100, expand: ["data.default_price"] });
  const matches = products.filter((product) => product.metadata?.[PLAN_METADATA_KEY] === plan);
  if (matches.length > 1) console.error(`[billing] ${matches.length} active Stripe products have ${PLAN_METADATA_KEY}=${plan}; using the most recent`);
  for (const product of matches) {
    const price = product.default_price;
    if (typeof price === "object" && usable(price)) return price;
  }
  return null;
}
