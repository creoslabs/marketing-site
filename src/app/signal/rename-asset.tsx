"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/app/modal";
import { Button, appStyles as s } from "@/components/app/ui";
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
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      <form
        style={{ display: "flex", flexDirection: "column", gap: 10 }}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, color: "var(--ws-ink-60)" }}>
          Display name
          <input className={s.input} autoFocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="For example, Testimonial V2" />
        </label>
        <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.5 }}>
          Original file name, kept as it was: <b style={{ color: "var(--ws-ink-60)" }}>{filename}</b>. Leave the field empty to show the file name instead.
        </span>
      </form>
    </Modal>
  );
}

export function RenameButton({ assetId, current, filename, canEdit }: { assetId: string; current: string | null; filename: string; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  if (!canEdit) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} style={{ all: "unset", cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--ws-ink-60)" }} aria-label="Rename this creative">
        Rename
      </button>
      {open && <RenameDialog assetId={assetId} current={current} filename={filename} onClose={() => setOpen(false)} />}
    </>
  );
}
