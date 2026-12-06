"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/app/ui";

export function AcceptInvite({ token, orgName }: { token: string; orgName: string }) {
  const router = useRouter();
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
    router.push("/signal");
    router.refresh();
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
      <Button variant="primary" onClick={accept} disabled={busy}>
        {busy ? "Joining…" : `Join ${orgName}`}
      </Button>
      {error && (
        <span role="alert" style={{ fontSize: 14, color: "var(--ws-warn)", lineHeight: 1.4 }}>
          {error}
        </span>
      )}
    </div>
  );
}
