// While testing on the real site with test keys, STRIPE_BILLING_TESTERS (comma-separated emails) limits online payment to those people:
// everyone else keeps today's Billing page and can't open Checkout, so nobody can take a paid plan with a test card. Unset, it is open to
// every owner. The webhook isn't limited: it only acts on subscriptions Stripe really has.
export function billingOpenTo(email: string | null | undefined): boolean {
  const testers = (process.env.STRIPE_BILLING_TESTERS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (testers.length === 0) return true;
  return !!email && testers.includes(email.trim().toLowerCase());
}
