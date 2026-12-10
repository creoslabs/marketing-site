"use client";

import { useState } from "react";
import { useDashboardHref } from "@/lib/use-product-href";
import { ActionButton } from "@/components/signal/signal-ui";
import { AuthError } from "@/components/signal/auth";

export function AcceptInvite({ token, orgName }: { token: string; orgName: string }) {
  // The real Signal dashboard address (its own subdomain in production).
  const dashboardHref = useDashboardHref("signal");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/invites/${token}/accept`, { method: "POST" });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setBusy(false);
      setError(data?.error ?? "Couldn't accept the invitation.");
      return;
    }
    window.location.assign(dashboardHref);
  }

  return (
    <>
      <ActionButton scale="lg" full onClick={accept} disabled={busy}>
        {busy ? "Joining…" : `Join ${orgName}`}
      </ActionButton>
      <AuthError>{error}</AuthError>
    </>
  );
}
