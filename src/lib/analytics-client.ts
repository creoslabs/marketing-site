"use client";

import posthog from "posthog-js";

// Ties browser events to the same opaque person and organisation ids the server uses. No email, name
// or other personal detail is ever attached. Operator accounts are opted out so they don't count as
// customers. Safe to call more than once; it never throws and does nothing if analytics isn't configured.
//
// The answer is remembered for this tab for a few minutes, so a full page load doesn't cost a server
// call each time. The memory is cleared at sign-in and sign-out. The time limit covers the one case
// those can't: signing in as someone else in another tab.

type Identity = { id: string; org: string | null; capture: boolean };

const KEY = "creos_analytics_identity";
const MAX_AGE_MS = 10 * 60 * 1000;

function remembered(): Identity | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Identity & { at: number };
    return Date.now() - v.at < MAX_AGE_MS ? v : null;
  } catch {
    return null;
  }
}

function apply(who: Identity) {
  if (!who.capture) {
    posthog.opt_out_capturing();
    return;
  }
  posthog.opt_in_capturing();
  if (posthog.get_distinct_id() !== who.id) posthog.identify(who.id);
  if (who.org) posthog.group("organisation", who.org);
}

export async function identifyForAnalytics(options: { fresh?: boolean } = {}): Promise<void> {
  try {
    if (!posthog.__loaded) return;
    const known = options.fresh ? null : remembered();
    if (known) return apply(known);
    const res = await fetch("/api/analytics/identity", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { id?: string; org?: string | null; capture?: boolean };
    const who: Identity = { id: data.id ?? "", org: data.org ?? null, capture: Boolean(data.capture && data.id) };
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ ...who, at: Date.now() }));
    } catch {
      // Private mode or full storage: just ask again next time.
    }
    apply(who);
  } catch {
    // Analytics must never get in the way of signing in.
  }
}

// For sign-out: forget the remembered answer and start PostHog afresh.
export function resetAnalyticsIdentity(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
  try {
    posthog.reset();
  } catch {
    // Nothing to reset.
  }
}
