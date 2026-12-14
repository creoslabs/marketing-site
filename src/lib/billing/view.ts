import "server-only";
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getStripe } from "./stripe";
import { canPayOnline, loadAccountBilling } from "./account";
import { isLiveStatus } from "./sync";
import { syncSubscription } from "./sync-server";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

// What the Billing page shows about online payment. Built on the server from the account's stored state plus a few reads from Stripe (the
// card, billing details, recent invoices). Each Stripe read is optional: if Stripe is slow or down, the page still shows the plan.
export type BillingOnline = {
  // Who may subscribe or manage: owners only.
  canManage: boolean;
  // No live subscription, and not an Enterprise or custom arrangement.
  canSubscribe: boolean;
  hasCustomer: boolean;
  status: string | null;
  live: boolean;
  pastDue: boolean;
  // A subscription existed and has ended (the account is on trial limits).
  lapsed: boolean;
  periodEnd: string | null;
  cancelAt: string | null;
  card: { brand: string; last4: string; expMonth: number; expYear: number } | null;
  details: { name: string | null; email: string | null; taxId: string | null } | null;
  invoices: Array<{ id: string; date: string; amount: string; status: string; url: string | null }>;
  // Back from Checkout: confirmed (the subscription is live), pending (paid, Stripe still finishing), or cancelled. "changed": back from
  // switching plan in the portal.
  checkout: "success" | "pending" | "cancelled" | "changed" | null;
};

const money = (cents: number, currency: string) => new Intl.NumberFormat("en-AU", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);

function cardOf(pm: string | Stripe.PaymentMethod | null | undefined): BillingOnline["card"] {
  if (!pm || typeof pm === "string" || !pm.card) return null;
  return { brand: pm.card.brand, last4: pm.card.last4, expMonth: pm.card.exp_month, expYear: pm.card.exp_year };
}

type Args = {
  admin: Db;
  orgId: string;
  userId: string;
  email: string | null;
  isOwner: boolean;
  custom: boolean;
  checkoutParam?: string;
  changedParam?: boolean;
  sessionId?: string;
};

// Null when online payment is off (no STRIPE_SECRET_KEY), not switched on for this account or person (see canPayOnline), or the database
// doesn't have migration 0044 yet.
export async function loadBillingOnline({ admin, orgId, userId, email, isOwner, custom, checkoutParam, changedParam, sessionId }: Args): Promise<BillingOnline | null> {
  const stripe = getStripe();
  if (!stripe) return null;
  const before = await loadAccountBilling(admin, orgId);
  if (!before || !canPayOnline(before, email)) return null;

  // Back from Checkout: read the finished session and apply it now, so the page is right without waiting for the webhook. Only a session
  // that belongs to this account is used.
  let checkout: BillingOnline["checkout"] = checkoutParam === "cancelled" ? "cancelled" : null;
  // Back from a plan change in the portal: apply it now rather than wait for the webhook.
  if (changedParam && isOwner) {
    const current = await loadAccountBilling(admin, orgId);
    if (current?.subscriptionId) {
      try {
        await syncSubscription(stripe, admin, current.subscriptionId);
        checkout = "changed";
      } catch (err) {
        console.error("[billing] couldn't refresh the subscription after a plan change:", err);
      }
    }
  }
  if (checkoutParam === "success") {
    checkout = "pending";
    if (sessionId && /^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
      try {
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
        if (session.client_reference_id === orgId && subId) await syncSubscription(stripe, admin, subId, userId);
      } catch (err) {
        console.error("[billing] couldn't confirm the checkout session on return:", err);
      }
    }
  }

  const billing = await loadAccountBilling(admin, orgId);
  if (!billing) return null;

  const live = isLiveStatus(billing.status) && !!billing.subscriptionId;
  if (checkout === "pending" && live) checkout = "success";

  // The card, billing details and invoices (whose hosted pages carry the billing address) are read for owners only.
  const customerId = isOwner ? billing.customerId : null;
  const [subscription, customer, invoices] = await Promise.all([
    isOwner && billing.subscriptionId && live ? stripe.subscriptions.retrieve(billing.subscriptionId, { expand: ["default_payment_method"] }).catch(() => null) : Promise.resolve(null),
    customerId ? stripe.customers.retrieve(customerId, { expand: ["invoice_settings.default_payment_method", "tax_ids"] }).catch(() => null) : Promise.resolve(null),
    customerId ? stripe.invoices.list({ customer: customerId, limit: 6 }).catch(() => null) : Promise.resolve(null),
  ]);
  const activeCustomer = customer && !customer.deleted ? customer : null;

  return {
    canManage: isOwner,
    canSubscribe: !live && billing.plan !== "enterprise" && !custom,
    hasCustomer: !!billing.customerId,
    status: billing.status,
    live,
    pastDue: billing.status === "past_due",
    // A first payment that never went through (incomplete, incomplete_expired) isn't a subscription that ended.
    lapsed: !!billing.subscriptionId && !live && billing.status !== "incomplete" && billing.status !== "incomplete_expired",
    periodEnd: billing.periodEnd,
    cancelAt: live ? billing.cancelAt : null,
    card: cardOf(subscription?.default_payment_method) ?? cardOf(activeCustomer?.invoice_settings?.default_payment_method),
    details: activeCustomer ? { name: activeCustomer.name ?? null, email: activeCustomer.email ?? null, taxId: activeCustomer.tax_ids?.data[0]?.value ?? null } : null,
    invoices: (invoices?.data ?? [])
      .filter((inv) => inv.status !== "draft")
      .map((inv) => ({ id: inv.id ?? inv.number ?? String(inv.created), date: new Date(inv.created * 1000).toISOString(), amount: money(inv.total, inv.currency), status: inv.status ?? "open", url: inv.hosted_invoice_url ?? null })),
    checkout,
  };
}
