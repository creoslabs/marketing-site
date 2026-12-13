// Creates what Signal's Stripe billing needs, in whichever Stripe mode the key is for: one product per plan, its monthly AUD price (amount
// from src/components/site/signal-plans.ts, tax-exclusive, carrying the lookup key in src/lib/billing/plans.ts), and a Customer Portal
// configuration that lets an owner switch between the three plans, update the card and billing details, see invoices and cancel at the
// end of the period.
//
//   npx tsx scripts/stripe-setup.ts            test mode (needs an sk_test_ key)
//   npx tsx scripts/stripe-setup.ts --live     live mode (needs an sk_live_ key; asks nothing else, so check the prices first)
//
// Safe to run again. A plan whose price already matches is left alone. If a list price changed, a new price takes over the lookup key
// (existing subscribers stay on the old price until they're moved in Stripe). A new portal configuration is made each run; put the id it
// prints in STRIPE_PORTAL_CONFIGURATION.
//
// Reads .env.local. Needs STRIPE_SECRET_KEY.
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

import Stripe from "stripe";
import { SIGNAL_PLANS } from "../src/components/site/signal-plans";
import { PAID_PLANS, PRICE_LOOKUP_KEY, type PaidPlan } from "../src/lib/billing/plans";
import { PLAN_LABEL } from "../src/app/signal/report-branding";

const live = process.argv.includes("--live");
const key = process.env.STRIPE_SECRET_KEY?.trim();
if (!key) {
  console.error("STRIPE_SECRET_KEY is not set (in .env.local or the environment).");
  process.exit(1);
}
if (key.startsWith("sk_live_") && !live) {
  console.error("That is a live key. Run with --live if you mean to set up live mode.");
  process.exit(1);
}
if (live && !key.startsWith("sk_live_")) {
  console.error("--live was given but the key isn't a live key (sk_live_...).");
  process.exit(1);
}

const stripe = new Stripe(key);
const cardId = (plan: PaidPlan) => (plan === "agency_pro" ? "agency-pro" : plan);

// Shown on Checkout, the portal and invoices. Only what each plan includes today (src/lib/signal/entitlements.ts, src/lib/signal/plans.ts).
const DESCRIPTION: Record<PaidPlan, string> = {
  brand:
    "Creative assurance for in-house marketing teams. Score, assess and improve static and video ads for every supported platform and placement, with timestamped feedback and the highest-impact recommendation. 1 brand workspace, 100 analyses a month, unlimited team members.",
  agency:
    "Advanced creative intelligence for performance and creative agencies. Everything in Brand, plus beat-by-beat video analysis, detailed revision briefs, alternative hooks and CTAs, cross-placement comparisons and white-labelled reports. 5 client workspaces, 400 analyses a month shared across them, unlimited team members.",
  agency_pro:
    "Creative intelligence at scale for agencies with larger client portfolios. Everything in Agency, plus a portfolio overview across all your clients, with more workspaces on request. 15 client workspaces, 1,000 analyses a month shared across them, unlimited team members.",
};

// The portal's plan-switch tiers and its cancellation screen list these (as what the customer would lose). From signal-plans.ts.
const FEATURES: Record<PaidPlan, string[]> = {
  brand: [
    "1 brand workspace",
    "100 analyses a month",
    "Static and video creative assessments",
    "All supported advertising platforms",
    "Platform and placement-specific scoring",
    "Timestamped visual feedback",
    "Highest-impact creative recommendation",
    "Creative library and revision history",
    "Standard PDF assessment reports",
    "Unlimited team members",
  ],
  agency: [
    "Everything in Brand",
    "5 client workspaces",
    "400 analyses a month, shared across workspaces",
    "Beat-by-beat video analysis",
    "Detailed creative revision briefs",
    "Alternative hooks and CTA recommendations",
    "Cross-placement creative comparisons",
    "Benchmarking against each brand’s own history",
    "Detailed technical PDF reports",
    "White-labelled reports and custom agency branding",
    "Unlimited team members",
  ],
  agency_pro: [
    "Everything in Agency",
    "15 client workspaces",
    "1,000 analyses a month, shared across workspaces",
    "Portfolio overview across all your clients",
    "White-label reporting across all workspaces",
    "Additional workspaces on request",
    "Unlimited team members",
  ],
};

// What appears on the customer's bank statement for subscription payments (at most 22 characters).
const STATEMENT_DESCRIPTOR = "CREOS LABS SIGNAL";

async function ensureProduct(plan: PaidPlan): Promise<Stripe.Product> {
  const id = `signal_${plan}`;
  const name = `Signal ${PLAN_LABEL[plan]}`;
  const details = { name, description: DESCRIPTION[plan], marketing_features: FEATURES[plan].map((feature) => ({ name: feature })), statement_descriptor: STATEMENT_DESCRIPTOR };
  try {
    await stripe.products.retrieve(id);
    // Always brought in line with this file, so a changed description or feature list reaches Stripe on the next run.
    return await stripe.products.update(id, { active: true, ...details });
  } catch (err) {
    if ((err as { code?: string }).code !== "resource_missing") throw err;
    return stripe.products.create({ id, ...details, metadata: { signal_plan: plan }, tax_code: "txcd_10103001" /* SaaS, business use */ });
  }
}

async function ensurePrice(plan: PaidPlan, product: Stripe.Product): Promise<Stripe.Price> {
  const card = SIGNAL_PLANS.find((p) => p.id === cardId(plan));
  if (!card) throw new Error(`No list price for ${plan} in signal-plans.ts`);
  const amount = card.price * 100;
  const lookupKey = PRICE_LOOKUP_KEY[plan];
  const { data } = await stripe.prices.list({ lookup_keys: [lookupKey], limit: 1 });
  const current = data[0];
  if (current && current.active && current.unit_amount === amount && current.currency === "aud" && current.recurring?.interval === "month" && current.product === product.id) {
    console.log(`  ${PLAN_LABEL[plan]}: A$${card.price}/month already set up (${current.id})`);
    return current;
  }
  const price = await stripe.prices.create({
    product: product.id,
    currency: "aud",
    unit_amount: amount,
    recurring: { interval: "month" },
    tax_behavior: "exclusive",
    lookup_key: lookupKey,
    transfer_lookup_key: true,
    metadata: { signal_plan: plan },
  });
  if (current && current.active) await stripe.prices.update(current.id, { active: false });
  console.log(`  ${PLAN_LABEL[plan]}: created A$${card.price}/month (${price.id})${current ? `, replacing ${current.id}` : ""}`);
  return price;
}

async function main() {
  console.log(`Setting up Signal billing in ${live ? "LIVE" : "test"} mode.`);
  const products: Array<{ product: string; prices: string[] }> = [];
  for (const plan of PAID_PLANS) {
    const product = await ensureProduct(plan);
    const price = await ensurePrice(plan, product);
    products.push({ product: product.id, prices: [price.id] });
  }

  const portal = await stripe.billingPortal.configurations.create({
    name: "Signal",
    business_profile: { headline: "Creos Labs: manage your Signal subscription", privacy_policy_url: "https://www.creos-labs.com/privacy", terms_of_service_url: "https://www.creos-labs.com/terms" },
    features: {
      customer_update: { enabled: true, allowed_updates: ["name", "email", "address", "tax_id"] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end", cancellation_reason: { enabled: true, options: ["too_expensive", "missing_features", "switched_service", "unused", "other"] } },
      subscription_update: { enabled: true, default_allowed_updates: ["price"], proration_behavior: "create_prorations", products },
    },
  });
  console.log(`\nCustomer Portal configuration: ${portal.id}`);
  console.log(`Add to the environment: STRIPE_PORTAL_CONFIGURATION=${portal.id}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
