"use client";

import { useState } from "react";
import { useToast } from "@/components/ws-toast";
import { ActionButton } from "@/components/signal/signal-ui";
import { explainRequestError, fetchWithTimeout, readJson } from "@/lib/request";
import type { PaidPlan } from "@/lib/billing/plans";

// Shown while online payment is off (no Stripe key on the server).
export function AddPaymentButton() {
  const toast = useToast();
  return (
    <ActionButton variant="secondary" onClick={() => toast("Adding a payment method isn't available yet.")}>
      Add
    </ActionButton>
  );
}

export function EditBillingButton() {
  const toast = useToast();
  return (
    <ActionButton variant="link" onClick={() => toast("Editing billing details isn't available yet.")}>
      Edit
    </ActionButton>
  );
}

// Asks the server for a Stripe page (Checkout or the Customer Portal) and goes there. The button stays busy until the browser leaves.
function useStripeRedirect(endpoint: string, doing: string) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function go(body?: unknown) {
    setBusy(true);
    try {
      const res = await fetchWithTimeout(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) }, 20_000);
      const data = await readJson<{ url?: string; error?: string }>(res);
      if (res.ok && data?.url) {
        window.location.assign(data.url);
        return;
      }
      toast(data?.error ?? `Couldn't ${doing}. Try again in a moment.`);
    } catch (err) {
      toast(explainRequestError(err, doing));
    }
    setBusy(false);
  }
  return { busy, go };
}

export function SubscribeButton({ plan, planName }: { plan: PaidPlan; planName: string }) {
  const { busy, go } = useStripeRedirect("/api/billing/checkout", "open checkout");
  return (
    <ActionButton variant="secondary" onClick={() => go({ plan })} disabled={busy} aria-label={`Subscribe to ${planName}`}>
      {busy ? "Opening…" : "Subscribe"}
    </ActionButton>
  );
}

export function ManageBillingButton({ children, variant = "secondary" }: { children: string; variant?: "secondary" | "link" }) {
  const { busy, go } = useStripeRedirect("/api/billing/portal", "open billing");
  return (
    <ActionButton variant={variant} onClick={() => go()} disabled={busy}>
      {busy ? "Opening…" : children}
    </ActionButton>
  );
}

// Switch a live subscription to another plan: opens Stripe's confirmation page for exactly that change.
export function SwitchPlanButton({ plan, planName }: { plan: PaidPlan; planName: string }) {
  const { busy, go } = useStripeRedirect("/api/billing/portal", "open the plan change");
  return (
    <ActionButton variant="secondary" onClick={() => go({ plan })} disabled={busy} aria-label={`Switch to ${planName}`}>
      {busy ? "Opening…" : "Switch"}
    </ActionButton>
  );
}
