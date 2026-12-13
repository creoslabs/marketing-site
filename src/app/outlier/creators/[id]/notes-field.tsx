"use client";

import { useId, useState } from "react";
import { useToast } from "@/components/ws-toast";
import { Button } from "@/components/app/ui";
import { Field, Panel, PanelHead, TextArea } from "@/components/signal/signal-ui";
import m from "./creator.module.css";

// A private note on why this creator is on the watchlist: a Signal form in a panel. Saves with PATCH; the save button shows only while
// the text differs from what is saved.
export function NotesField({ creatorId, initialNotes }: { creatorId: string; initialNotes: string | null }) {
  const toast = useToast();
  const id = useId();
  const [notes, setNotes] = useState(initialNotes ?? "");
  // The last text that is known to be saved. Tracked here (rather than waiting
  // for a page refresh to hand back new props) so the Save button goes away
  // the moment the save succeeds.
  const [saved, setSaved] = useState(initialNotes ?? "");
  const [saving, setSaving] = useState(false);
  const dirty = notes !== saved;

  async function save() {
    setSaving(true);
    const res = await fetch(`/api/outlier/creators/${creatorId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes }),
    });
    setSaving(false);
    if (res.ok) {
      setSaved(notes);
      toast("Note saved.", "success");
    } else {
      toast("Couldn't save that note.", "error");
    }
  }

  return (
    <Panel aria-label="Notes">
      <PanelHead title="Notes" sub="Only you can see this." />
      <div className={m.panelBody}>
        <Field label="Why I’m tracking them" htmlFor={id}>
          <TextArea id={id} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add a personal note" rows={2} />
        </Field>
        {dirty && (
          <div className={m.noteActions}>
            <Button variant="ghost" size="sm" onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save note"}
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}
