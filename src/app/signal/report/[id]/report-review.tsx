"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Chip, Mono, appStyles as s } from "@/components/app/ui";
import { useToast } from "@/components/ws-toast";
import { MANUAL_STATUSES, REVIEW_LABEL, type ReviewStatus } from "@/lib/signal/review";
import { DIMENSIONS, labelFor } from "@/lib/signal/taxonomy";
import type { ReviewData } from "@/lib/signal/review-server";

const when = (iso: string) => new Date(iso).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, color: "var(--ws-ink-60)" }}>
      {label}
      {children}
    </label>
  );
}

// The human side of a creative: review status, reviewer, notes, history, tags, and how it was classified. Everything here is a
// person's decision or record, kept apart from the AI assessment on the other tabs. Every change goes to the server, which checks
// the person's role and that the creative is in their organisation; the controls shown only reflect what that will allow.
export function ReviewTab({ assetId, data, canReview, canApprove }: { assetId: string; data: ReviewData; canReview: boolean; canApprove: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [tag, setTag] = useState("");

  async function act(body: Record<string, unknown>, done: string): Promise<boolean> {
    setBusy(true);
    const res = await fetch(`/api/signal/assets/${assetId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = (await res.json().catch(() => null)) as { error?: string } | null;
    setBusy(false);
    if (!res.ok) {
      toast(j?.error ?? "That didn’t save.", "error");
      return false;
    }
    toast(done, "success");
    router.refresh();
    return true;
  }

  const statuses = MANUAL_STATUSES.filter((st) => canApprove || st !== "approved_for_testing");
  const inList = statuses.includes(data.status) ? statuses : [data.status, ...statuses];

  return (
    <div style={{ display: "grid", gap: 20, gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", alignItems: "start" }}>
      <Card style={{ padding: 20, gap: 14 }}>
        <Mono className={s.cardLabel}>Human review</Mono>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>
          The assessment is Signal&rsquo;s. Review and approval are your team&rsquo;s: approving a creative for testing is a person&rsquo;s decision and is recorded with who made it.
        </p>
        <Field label="Status">
          <select className={s.input} value={data.status} disabled={!canReview || busy} onChange={(e) => act({ type: "status", status: e.target.value, ...(statusNote.trim() ? { note: statusNote } : {}) }, `Marked ${REVIEW_LABEL[e.target.value as ReviewStatus].toLowerCase()}.`).then((ok) => ok && setStatusNote(""))}>
            {inList.map((st) => (
              <option key={st} value={st} disabled={!MANUAL_STATUSES.includes(st)}>
                {REVIEW_LABEL[st]}
              </option>
            ))}
          </select>
        </Field>
        {canReview && (
          <Field label="Note for the next status change (optional)">
            <input className={s.input} value={statusNote} onChange={(e) => setStatusNote(e.target.value)} maxLength={1000} placeholder="Why it moved" />
          </Field>
        )}
        {!canApprove && canReview && <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Approval for testing needs an admin or owner.</span>}
        <Field label="Reviewer">
          <select className={s.input} value={data.reviewerId ?? ""} disabled={!canReview || busy} onChange={(e) => act({ type: "reviewer", reviewerId: e.target.value || null }, e.target.value ? "Reviewer assigned." : "Reviewer cleared.")}>
            <option value="">Nobody assigned</option>
            {data.members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name}
              </option>
            ))}
          </select>
        </Field>

        <Mono className={s.cardLabel} style={{ marginTop: 6 }}>
          Tags
        </Mono>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {data.tags.length === 0 && <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>No tags yet.</span>}
          {data.tags.map((t) => (
            <Chip key={t} variant="outline">
              {t}
              {canReview && (
                <button type="button" aria-label={`Remove tag ${t}`} disabled={busy} onClick={() => act({ type: "tag_remove", tag: t }, "Tag removed.")} style={{ all: "unset", cursor: "pointer", marginLeft: 6, color: "var(--ws-ink-45)" }}>
                  ×
                </button>
              )}
            </Chip>
          ))}
        </div>
        {canReview && (
          <form
            style={{ display: "flex", gap: 8 }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (tag.trim() && (await act({ type: "tag_add", tag }, "Tag added."))) setTag("");
            }}
          >
            <input className={s.input} value={tag} onChange={(e) => setTag(e.target.value)} maxLength={40} placeholder="Add a tag" aria-label="Add a tag" style={{ flex: 1, minWidth: 0 }} />
            <Button variant="ghost" size="sm" type="submit" disabled={busy || !tag.trim()}>
              Add
            </Button>
          </form>
        )}
      </Card>

      <Card style={{ padding: 20, gap: 14 }}>
        <Mono className={s.cardLabel}>Internal notes</Mono>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>Visible to your team only. Notes never appear on a shared report or a PDF.</p>
        {canReview && (
          <form
            style={{ display: "flex", flexDirection: "column", gap: 8 }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (note.trim() && (await act({ type: "note", body: note, internal: true }, "Note added."))) setNote("");
            }}
          >
            <textarea className={s.input} rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={4000} placeholder="Add a note for the team" aria-label="Add a note" style={{ resize: "vertical", height: "auto", padding: 12 }} />
            <div>
              <Button variant="ghost" size="sm" type="submit" disabled={busy || !note.trim()}>
                Add note
              </Button>
            </div>
          </form>
        )}
        {data.notes.length === 0 ? (
          <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>No notes yet.</span>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
            {data.notes.map((n) => (
              <li key={n.id} style={{ fontSize: 14, lineHeight: 1.5 }}>
                <div style={{ whiteSpace: "pre-wrap" }}>{n.body}</div>
                <div style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
                  {n.author} · {when(n.at)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card style={{ padding: 20, gap: 14 }}>
        <Mono className={s.cardLabel}>Creative profile</Mono>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>
          {data.classified
            ? "How Signal read this creative, from its frames. Labels in italics are Signal’s inference; a tick marks one your team corrected. Where the evidence doesn’t support a label, none is given."
            : "This analysis was made before Signal described creative this way, so there is nothing inferred. You can still record your own labels."}
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {DIMENSIONS.map((d) => {
            const r = data.classification[d.key];
            return (
              <div key={d.key} style={{ display: "grid", gridTemplateColumns: "minmax(110px, 1fr) minmax(0, 1.4fr)", gap: 10, alignItems: "center" }}>
                <div style={{ fontSize: 13 }}>
                  <div style={{ fontWeight: 600 }}>{d.label}</div>
                  {r?.source === "inferred" && (r.confidence || r.evidence) && (
                    <div style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.4 }}>
                      {r.confidence ? `${r.confidence} confidence` : ""}
                      {r.evidence ? `${r.confidence ? ": " : ""}${r.evidence}` : ""}
                    </div>
                  )}
                  {r?.source === "user" && r.inferredValue && <div style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Signal inferred {labelFor(d.key, r.inferredValue)}</div>}
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <select
                    className={s.input}
                    aria-label={d.label}
                    value={r?.value ?? ""}
                    disabled={!canReview || busy}
                    style={{ fontStyle: r?.source === "inferred" ? "italic" : "normal", flex: 1, minWidth: 0 }}
                    onChange={(e) => act(e.target.value ? { type: "classification", dimension: d.key, value: e.target.value } : { type: "classification", dimension: d.key, value: null }, "Saved.")}
                  >
                    <option value="">Not known</option>
                    {d.values.map((v) => (
                      <option key={v.value} value={v.value}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                  {canReview && r?.source === "user" && (
                    <button type="button" className={s.iconBtn} title="Back to Signal’s inference" aria-label={`Reset ${d.label} to Signal’s inference`} disabled={busy} onClick={() => act({ type: "classification", dimension: d.key, reset: true }, "Back to Signal’s inference.")}>
                      ↺
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card style={{ padding: 20, gap: 14 }}>
        <Mono className={s.cardLabel}>History</Mono>
        {data.events.length === 0 ? (
          <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>No changes yet. Status changes, reviewer assignments and approvals are recorded here.</span>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
            {data.events.map((e) => (
              <li key={e.id} style={{ fontSize: 14, lineHeight: 1.45 }}>
                <b>{e.kind === "approval" ? "Approved for testing" : e.kind === "reviewer" ? (e.to ? `Reviewer assigned: ${data.members.find((m) => m.userId === e.to)?.name ?? "a team member"}` : "Reviewer cleared") : `${REVIEW_LABEL[(e.from ?? "assessment_complete") as ReviewStatus] ?? e.from} → ${REVIEW_LABEL[(e.to ?? "assessment_complete") as ReviewStatus] ?? e.to}`}</b>
                {e.note && <div style={{ color: "var(--ws-ink-60)" }}>{e.note}</div>}
                <div style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
                  {e.actor} · {when(e.at)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
