"use client";

import posthog from "posthog-js";

// Ties browser events to the same opaque id the server uses. No email, name or other personal
// detail is ever attached. Operator accounts are opted out so they don't count as customers.
// Safe to call more than once; it never throws and does nothing if analytics isn't configured.
export async function identifyForAnalytics(): Promise<void> {
  try {
    if (!posthog.__loaded) return;
    const res = await fetch("/api/analytics/identity", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { id?: string; capture?: boolean };
    if (!data.capture || !data.id) {
      posthog.opt_out_capturing();
      return;
    }
    posthog.opt_in_capturing();
    if (posthog.get_distinct_id() !== data.id) posthog.identify(data.id);
  } catch {
    // Analytics must never get in the way of signing in.
  }
}
