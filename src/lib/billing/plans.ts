import type { OrgPlan } from "@/app/signal/report-branding";

// The Signal plans sold through Stripe, and the lookup key each one's monthly AUD price carries in Stripe. Prices are found by lookup key,
// not by id, so test and live mode need no per-price settings, and a price change in Stripe (a new price that takes over the key with
// transfer_lookup_key) needs no deploy. scripts/stripe-setup.ts creates them from the list prices in src/components/site/signal-plans.ts.
export type PaidPlan = "brand" | "agency" | "agency_pro";
export const PAID_PLANS: PaidPlan[] = ["brand", "agency", "agency_pro"];

export const PRICE_LOOKUP_KEY: Record<PaidPlan, string> = {
  brand: "signal_brand_monthly_aud",
  agency: "signal_agency_monthly_aud",
  agency_pro: "signal_agency_pro_monthly_aud",
};

export function isPaidPlan(value: unknown): value is PaidPlan {
  return typeof value === "string" && (PAID_PLANS as string[]).includes(value);
}

export function planForLookupKey(key: string | null | undefined): PaidPlan | null {
  if (!key) return null;
  return PAID_PLANS.find((plan) => PRICE_LOOKUP_KEY[plan] === key) ?? null;
}

// The other way a price is recognised: its product carries this metadata key with the plan as the value (signal_plan = brand), which is
// easy to set in the Stripe dashboard. The lookup key wins when both are present.
export const PLAN_METADATA_KEY = "signal_plan";

export function planForPrice(lookupKey: string | null | undefined, productPlan: string | null | undefined): PaidPlan | null {
  return planForLookupKey(lookupKey) ?? (isPaidPlan(productPlan) ? productPlan : null);
}

// The plan the account falls back to when its subscription ends.
export const LAPSED_PLAN: OrgPlan = "trial";
