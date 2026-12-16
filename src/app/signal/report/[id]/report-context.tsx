"use client";

import { useState } from "react";
import { Disclosure } from "@/components/app/controls";
import { useRouter } from "next/navigation";
import { Button, Card, Chip } from "@/components/app/ui";
import { useToast } from "@/components/ws-toast";
import type { StoredCorrection } from "@/lib/signal/context-correction";
import type { CreativeContext } from "@/lib/signal/applicability";
import { adaptationNote, ARCHETYPE_LABEL, AUDIO_LABEL, contextRows, OFFERING_LABEL, setAsideCriteria, STYLE_LABEL } from "@/lib/signal/context-summary";
import { calendarDate } from "../../dates";

type Strategic = { name: string; status: string; applicability?: "optional"; evidence: string }[];

const selectStyle = { font: "inherit", fontSize: 13, padding: "6px 8px", borderRadius: 8, border: "1px solid var(--ws-hairline-strong)", background: "var(--ws-surface)", color: "var(--ws-ink)", minWidth: 0 } as const;

// Where a person tells Signal what the creative really is. It saves the correction beside the analysis and changes nothing that was
// scored: the saved score and findings stay exactly as they were, and the page says how to reassess under the corrected reading.
function ContextEditor({ assetId, context, correction, onClose }: { assetId: string; context: CreativeContext | null; correction: StoredCorrection | null; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [v, setV] = useState({ archetype: context?.archetype ?? "", productionStyle: context?.productionStyle ?? "", offering: context?.offering ?? "", audioIntent: context?.audioIntent ?? "", note: correction?.current.note ?? "" });
  const field = (label: string, key: "archetype" | "productionStyle" | "offering" | "audioIntent", labels: Record<string, string>) => (
    <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "var(--ws-ink-60)" }}>
      {label}
      <select value={v[key]} onChange={(e) => setV((p) => ({ ...p, [key]: e.target.value }))} style={selectStyle} aria-label={label}>
        <option value="">Leave as Signal read it</option>
        {Object.entries(labels).map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
  async function save() {
    setBusy(true);
    const res = await fetch(`/api/signal/assets/${assetId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "context", correction: v }) });
    const j = (await res.json().catch(() => null)) as { error?: string; skipped?: { reason: string }[] } | null;
    setBusy(false);
    if (!res.ok || (j?.skipped && j.skipped.length > 0 && !("updated" in (j ?? {})))) {
      toast(j?.error ?? j?.skipped?.[0]?.reason ?? "That didn’t save.", "error");
      return;
    }
    setSaved(true);
    toast("Saved. Reassess to apply it.", "success");
    router.refresh();
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, borderTop: "1px solid var(--ws-hairline)", paddingTop: 12 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
        {field("Creative type", "archetype", ARCHETYPE_LABEL)}
        {field("Production style", "productionStyle", STYLE_LABEL)}
        {field("What it advertises", "offering", OFFERING_LABEL)}
        {field("Audio approach", "audioIntent", AUDIO_LABEL)}
      </div>
      <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "var(--ws-ink-60)" }}>
        Anything else about the creative (kept for your team; never sent to the AI)
        <textarea value={v.note} onChange={(e) => setV((p) => ({ ...p, note: e.target.value }))} maxLength={500} rows={2} style={{ ...selectStyle, resize: "vertical" }} aria-label="Additional context" />
      </label>
      <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: "var(--ws-ink-60)", maxWidth: 680 }}>
        This changes what Signal expects of the creative, not whether it is assessed: the opening, the message and the next step are always scored, and technical requirements never change. Your saved score and findings stay as they are. To score it under the corrected reading, upload the same file as a revision. Its saved analysis is reused when still current, which normally does not use an analysis credit; if it has expired it counts as one analysis. Messaging angle is edited under Classifications in the analysis status panel.
      </p>
      {saved && <p style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>Saved and recorded. Use “Upload revision” in the header with the same file to reassess.</p>}
      <div style={{ display: "flex", gap: 8 }}>
        <Button variant="primary" size="sm" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save correction"}
        </Button>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
}

// How Signal read the creative, from the saved analysis. Compact and honest: a dimension it didn't read isn't shown, an
// inference is labelled as one, and a person's correction is labelled as theirs.
export function CreativeContextCard({ context, objective, strategic, assetId, canEdit = false, correction = null }: { context: CreativeContext | null; objective: string | null; strategic: Strategic; assetId?: string; canEdit?: boolean; correction?: StoredCorrection | null }) {
  const [editing, setEditing] = useState(false);
  const { rows, confidence } = contextRows(context, objective);
  const editable = canEdit && !!assetId;
  if (rows.length === 0 && !editable) return null;
  const note = adaptationNote(strategic);
  return (
    <Card style={{ padding: 16, gap: 10 }} as="section">
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0, fontSize: 15, lineHeight: "22px", fontWeight: 600 }}>Creative context</h3>
        <span style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
          {confidence === "low" && <span style={{ fontSize: 12, color: "var(--ws-ink-60)" }}>Low confidence: nothing has been set aside because of this reading</span>}
          {editable && (
            <button type="button" onClick={() => setEditing((e) => !e)} aria-expanded={editing} style={{ all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", minHeight: 24, fontSize: 13, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3 }}>
              {editing ? "Cancel" : "Correct this"}
            </button>
          )}
        </span>
      </div>
      {rows.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: "var(--ws-ink-60)" }}>Signal did not record how it read this creative. You can describe it yourself.</p>
      ) : (
        <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px 20px" }}>
          {rows.map((r) => (
            <div key={r.label} style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <dt style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
                {r.label}
                {r.label !== "Objective" && <span> · {r.how === "confirmed" ? "confirmed" : "inferred"}</span>}
              </dt>
              <dd style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {note && <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--ws-ink-60)", maxWidth: 720 }}>{note}</p>}
      {correction && (
        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: "var(--ws-ink-60)", maxWidth: 720 }}>
          Corrected by your team{correction.at ? ` on ${calendarDate(correction.at, { day: "numeric", month: "short" })}` : ""}
          {correction.current.note ? `: “${correction.current.note}”` : ""}. The saved score reflects Signal’s original reading; upload the file as a revision to score it under the corrected one.
        </p>
      )}
      {editing && assetId && <ContextEditor assetId={assetId} context={context} correction={correction} onClose={() => setEditing(false)} />}
    </Card>
  );
}

// Why a check was not scored, one line each, kept closed until asked for: the overview is not the place for every exclusion.
export function SetAsideCriteria({ strategic }: { strategic: Strategic }) {
  const set = setAsideCriteria(strategic);
  if (set.length === 0) return null;
  return (
    <Disclosure style={{ border: "1px solid var(--ws-hairline)", borderRadius: "var(--ws-radius-sm)", padding: "10px 14px" }} summaryStyle={{ fontSize: 14, fontWeight: 600 }} summary={`Not scored for this creative (${set.length})`}>
      <ul style={{ listStyle: "none", margin: "10px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {set.map((s) => (
          <li key={s.name} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{s.label}</span>
              <Chip variant="outline">{s.kind === "optional" ? "Optional technique" : "Not applicable"}</Chip>
            </span>
            <span style={{ fontSize: 13, lineHeight: 1.45, color: "var(--ws-ink-60)" }}>{s.reason}</span>
          </li>
        ))}
      </ul>
    </Disclosure>
  );
}

// Different concepts to try as separate versions. Hypotheses, not corrections: nothing here lowers the score.
export function TestIdeasCard({ ideas }: { ideas: string[] }) {
  if (ideas.length === 0) return null;
  return (
    <Card style={{ padding: 16, gap: 8 }} as="section">
      <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Alternative concepts to test</h3>
      <p style={{ margin: 0, fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>These would change the creative’s approach, so they are ideas for separate versions, not fixes. They do not affect this creative’s readiness.</p>
      <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6, fontSize: 14, lineHeight: 1.5 }}>
        {ideas.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </Card>
  );
}
