"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/app/modal";
import { useToast } from "@/components/ws-toast";
import { ActionButton, Field, SelectInput } from "@/components/signal/signal-ui";
import { DIMENSIONS, labelFor, type Resolved } from "@/lib/signal/taxonomy";
import { choicesFor, currentChoice, labelEdits, type CreativeLabels } from "@/lib/signal/label-edits";
import r from "./figma-report.module.css";

// The Overview's creative labels: format, messaging angle and the rest, the labels the library and the opportunity map group by. A
// supporting card in the side column, not a score. People who can edit correct a label by choosing from Signal's fixed list (never free
// text), mark it not known, or return it to Signal's inference; the analysis itself is never changed.
export function LabelsCard({ assetId, labels, canEdit }: { assetId: string; labels: CreativeLabels; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const known = DIMENSIONS.flatMap((d) => (labels.resolved[d.key] ? [{ d, x: labels.resolved[d.key] as Resolved }] : []));
  const byTeam = known.filter(({ x }) => x.source === "user").length;
  return (
    <aside className={`${r.sideCard} ${r.labels}`} aria-label="Creative labels">
      <div className={r.sideHead}>
        <p className={r.sideKicker}>CREATIVE LABELS</p>
        {known.length > 0 && <span className={r.sideCount}>{known.length} of {DIMENSIONS.length} labelled</span>}
      </div>
      {known.length === 0 ? (
        <p className={r.labelsNote}>Not classified yet.</p>
      ) : (
        <>
          <dl className={r.labelsList}>
            {known.map(({ d, x }) => (
              <div key={d.key} className={r.labelsRow}>
                <dt>{d.label}</dt>
                <dd title={x.evidence}>
                  {labelFor(d.key, x.value)}
                  {x.source === "user" && <span className={r.labelsBy}>Set by your team</span>}
                </dd>
              </div>
            ))}
          </dl>
          <p className={r.labelsNote}>{byTeam === known.length ? "Set by your team." : byTeam > 0 ? "Signal’s inference from the frames, except where set by your team." : "Signal’s inference from the frames."}</p>
        </>
      )}
      {canEdit && (
        <div className={r.labelsActions}>
          <ActionButton variant="link" onClick={() => setEditing(true)}>
            {known.length === 0 ? "Add labels" : "Edit labels"}
          </ActionButton>
          {known.length === 0 && <Link href="/signal/opportunities">Or classify it from the frames Signal kept</Link>}
        </div>
      )}
      {editing && <EditLabels assetId={assetId} labels={labels} onClose={() => setEditing(false)} />}
    </aside>
  );
}

function EditLabels({ assetId, labels, onClose }: { assetId: string; labels: CreativeLabels; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Record<string, string>>(() => Object.fromEntries(DIMENSIONS.map((d) => [d.key, currentChoice(labels, d.key)])));
  const edits = labelEdits(labels, chosen);

  async function save() {
    if (edits.length === 0) return onClose();
    setBusy(true);
    setError(null);
    // One request per changed label, in order; a failure stops there, and what was already saved stays saved and is shown on refresh.
    let saved = 0;
    for (const edit of edits) {
      const res = await fetch(`/api/signal/assets/${assetId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(edit) }).catch(() => null);
      if (!res?.ok) {
        const j = (await res?.json().catch(() => null)) as { error?: string } | null;
        setBusy(false);
        setError(`${j?.error ?? "The connection dropped."} ${saved > 0 ? `${saved} of ${edits.length} changes were saved; ` : "Nothing was saved; "}try again.`);
        if (saved > 0) router.refresh();
        return;
      }
      saved += 1;
    }
    setBusy(false);
    toast(saved === 1 ? "Label saved." : `${saved} labels saved.`, "success");
    router.refresh();
    onClose();
  }

  const hintFor = (key: string) => {
    const inferred = labels.inferred[key];
    if (key in labels.overrides) return inferred ? `Set by your team. Signal inferred ${labelFor(key, inferred)}.` : "Set by your team. Signal found no label.";
    const r = labels.resolved[key];
    return inferred ? `Signal’s inference${r?.confidence ? `, ${r.confidence} confidence` : ""}${r?.evidence ? `: ${r.evidence}` : ""}.` : "Signal found no label.";
  };

  return (
    <Modal
      title="Edit creative labels"
      onClose={onClose}
      busy={busy}
      width={520}
      footer={
        <>
          <ActionButton variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </ActionButton>
          <ActionButton onClick={() => void save()} disabled={busy || edits.length === 0}>
            {busy ? "Saving…" : edits.length > 1 ? `Save ${edits.length} changes` : "Save"}
          </ActionButton>
        </>
      }
    >
      <p className={r.labelsLede}>Choose from Signal’s list for each. Your choice is used in the library and the opportunity map; the analysis and its score do not change.</p>
      <div className={r.labelsForm}>
        {DIMENSIONS.map((d) => (
          <Field key={d.key} label={d.label} htmlFor={`label-${d.key}`} hint={hintFor(d.key)}>
            <SelectInput id={`label-${d.key}`} value={chosen[d.key]} disabled={busy} onChange={(e) => setChosen((c) => ({ ...c, [d.key]: e.target.value }))}>
              {choicesFor(labels, d.key).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </SelectInput>
          </Field>
        ))}
      </div>
      {error && (
        <p className={r.labelsError} role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
