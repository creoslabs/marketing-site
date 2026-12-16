"use client";

import { useState } from "react";
import posthog from "posthog-js";
import { useToast } from "@/components/ws-toast";
import { useConfirm } from "@/components/ws-confirm";
import { Button } from "@/components/app/ui";
import { ActionButton, Callout, Field, SelectInput, TextInput } from "@/components/signal/signal-ui";
import { Modal } from "@/components/app/modal";
import type { ShareState } from "@/lib/signal/shares";
import { calendarDate } from "../../dates";

const EXPIRY_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "Never expires" },
  { value: "7", label: "Expires in 7 days" },
  { value: "30", label: "Expires in 30 days" },
  { value: "90", label: "Expires in 90 days" },
];

// Calendar dates, written in UTC on the server and in the browser alike (dates.ts, rule 1).
function when(iso: string | null) {
  if (!iso) return null;
  return calendarDate(iso, { month: "short", day: "numeric", year: "numeric" }, "en-US");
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
        <Modal
          title="Share this report"
          onClose={closeDialog}
          busy={busy}
          width={520}
          footer={
            share ? (
              <>
                <ActionButton variant="dangerLink" onClick={turnOff} disabled={busy}>
                  Turn this link off
                </ActionButton>
                <ActionButton onClick={copy}>Copy link</ActionButton>
              </>
            ) : (
              <>
                <ActionButton variant="secondary" onClick={closeDialog} disabled={busy}>
                  Cancel
                </ActionButton>
                <ActionButton onClick={create} disabled={busy}>
                  {busy ? "Creating…" : "Create link"}
                </ActionButton>
              </>
            )
          }
        >
          {share ? (
            <>
              <p style={{ margin: 0 }}>Anyone with this link can read the report, no account needed. They can’t change anything, and they won’t see your other work.</p>
              <Field label="Share link" htmlFor="share-url">
                <TextInput id="share-url" readOnly value={share.url} onFocus={(e) => e.currentTarget.select()} />
              </Field>
              <Callout>
                {share.views} view{share.views === 1 ? "" : "s"}
                {share.lastViewedAt ? `, last opened ${when(share.lastViewedAt)}` : ", not opened yet"}. {share.expiresAt ? `Expires ${when(share.expiresAt)}.` : "Never expires."} Views include your own; link previews drawn by chat apps and email are not counted.
              </Callout>
            </>
          ) : (
            <>
              <p style={{ margin: 0 }}>Create a read-only link to send a client. They see the score, the checks, what to fix and the findings, with your logo on it. You can switch it off whenever you like.</p>
              <Field label="Link expiry" htmlFor="share-expiry">
                <SelectInput id="share-expiry" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
                  {EXPIRY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </SelectInput>
              </Field>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
