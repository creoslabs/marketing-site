// Who may pay online. An account can when the platform admin has switched "Can pay online" on for it (organisations.billing_online,
// migration 0045). Separately, STRIPE_BILLING_TESTERS (comma-separated emails) names people who always can, which is how the operator tests
// with Stripe test keys on the real site; STRIPE_BILLING_TESTERS=* opens it to every account. Anyone else keeps the Billing page without
// payment and can't open Checkout or the portal. The webhook isn't limited: it only acts on subscriptions Stripe really has.
export function billingOpenTo({ email, accountOn }: { email: string | null | undefined; accountOn: boolean }): boolean {
  if (accountOn) return true;
  const testers = (process.env.STRIPE_BILLING_TESTERS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (testers.includes("*")) return true;
  return !!email && testers.includes(email.trim().toLowerCase());
}
