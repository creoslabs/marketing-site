"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/app/modal";
import { ActionButton, Field, TextInput } from "@/components/signal/signal-ui";
import { useToast } from "@/components/ws-toast";

// Rename a creative for the team's use. The original file name is kept as metadata and is shown beneath the field; clearing the
// name brings it back as the title. One request to the same server action every other creative change goes through.
export function RenameDialog({ assetId, current, filename, onClose }: { assetId: string; current: string | null; filename: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(current ?? "");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const res = await fetch(`/api/signal/assets/${assetId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "rename", name }) });
    const j = (await res.json().catch(() => null)) as { error?: string } | null;
    setBusy(false);
    if (!res.ok) return toast(j?.error ?? "That didn’t save.", "error");
    toast(name.trim() ? "Renamed." : "Name cleared.", "success");
    onClose();
    router.refresh();
  }
  return (
    <Modal
      title="Rename creative"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <ActionButton variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </ActionButton>
          <ActionButton onClick={save} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </ActionButton>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label="Display name" htmlFor="rename-name" hint={`Original file name, kept as it was: ${filename}. Leave the field empty to show the file name instead.`}>
          <TextInput id="rename-name" autoFocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="For example, Testimonial V2" />
        </Field>
      </form>
    </Modal>
  );
}

export function RenameButton({ assetId, current, filename, canEdit }: { assetId: string; current: string | null; filename: string; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  if (!canEdit) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Rename this creative" title="Rename" style={{ all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: 6, color: "var(--ws-ink-60)", flex: "none" }}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />
        </svg>
      </button>
      {open && <RenameDialog assetId={assetId} current={current} filename={filename} onClose={() => setOpen(false)} />}
    </>
  );
}
