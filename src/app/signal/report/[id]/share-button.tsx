"use client";

import { useState } from "react";
import posthog from "posthog-js";
import { useToast } from "@/components/ws-toast";
import { useConfirm } from "@/components/ws-confirm";
import { Button, Mono, appStyles as s } from "@/components/app/ui";
import { Modal } from "@/components/app/modal";
import type { ShareState } from "@/lib/signal/shares";

const EXPIRY_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "Never expires" },
  { value: "7", label: "Expires in 7 days" },
  { value: "30", label: "Expires in 30 days" },
  { value: "90", label: "Expires in 90 days" },
];

function when(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// Sends a read-only copy of this report to someone without an account: a link
// the client opens in their browser. It can be switched off at any time, and
// shows how many times it has been opened.
// With `control`, the dialog is opened from elsewhere (the report's overflow menu) and no button is drawn.
export function ShareButton({ assetId, initial, size, control }: { assetId: string; initial: ShareState | null; size?: "sm"; control?: { open: boolean; onClose: () => void } }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [openLocal, setOpen] = useState(false);
  const open = control ? control.open : openLocal;
  const closeDialog = () => (control ? control.onClose() : setOpen(false));
  const [share, setShare] = useState<ShareState | null>(initial);
  const [expiry, setExpiry] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    const res = await fetch(`/api/signal/assets/${assetId}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expiresInDays: expiry ? Number(expiry) : null }),
    });
    const data = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok || !data?.share) {
      toast(data?.error ?? "Couldn't create the link.", "error");
      return;
    }
    setShare(data.share as ShareState);
    posthog.capture("report_share_link_created", { expires_in_days: expiry ? Number(expiry) : null });
  }

  async function copy() {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(share.url);
      posthog.capture("report_share_link_copied");
      toast("Link copied.", "success");
    } catch {
      toast("Couldn't copy — select the link and copy it instead.", "error");
    }
  }

  async function turnOff() {
    const ok = await confirm({
      title: "Turn this link off?",
      description: "Anyone with the link will see “no longer available”. You can share the report again with a new link.",
      confirmLabel: "Turn off",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    const res = await fetch(`/api/signal/assets/${assetId}/share`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      toast(data?.error ?? "Couldn't turn the link off.", "error");
      return;
    }
    setShare(null);
    posthog.capture("report_share_link_disabled");
    toast("Link turned off.", "success");
  }

  return (
    <>
      {!control && (
        <Button variant="ghost" size={size} icon="external" onClick={() => setOpen(true)}>
          {share ? "Shared" : "Share"}
        </Button>
      )}
      {open && (
        <Modal title="Share this report" onClose={closeDialog} busy={busy} width={520}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {share ? (
              <>
                <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
                  Anyone with this link can read the report — no account needed. They can’t change anything, and they won’t see your other work.
                </span>
                <div style={{ display: "flex", gap: 8 }}>
                  <input className={s.input} readOnly value={share.url} onFocus={(e) => e.currentTarget.select()} aria-label="Share link" style={{ flex: 1, minWidth: 0 }} />
                  <Button variant="primary" onClick={copy}>
                    Copy
                  </Button>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
                    {share.views} view{share.views === 1 ? "" : "s"}
                    {share.lastViewedAt ? ` · last opened ${when(share.lastViewedAt)}` : " · not opened yet"}
                  </Mono>
                  <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
                    {share.expiresAt ? `Expires ${when(share.expiresAt)}` : "Never expires"} · views include your own
                  </Mono>
                </div>
                <div>
                  <Button variant="linkDanger" onClick={turnOff} disabled={busy}>
                    Turn this link off
                  </Button>
                </div>
              </>
            ) : (
              <>
                <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
                  Create a read-only link to send a client. They see the score, the checks, what to fix and the findings, with your logo on it. You can switch it off whenever you like.
                </span>
                <select className={s.input} value={expiry} onChange={(e) => setExpiry(e.target.value)} aria-label="When the link expires">
                  {EXPIRY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <div>
                  <Button variant="primary" onClick={create} disabled={busy}>
                    {busy ? "Creating…" : "Create link"}
                  </Button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
