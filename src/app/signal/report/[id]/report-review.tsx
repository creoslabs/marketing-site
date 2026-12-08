"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Card, Chip, appStyles as s } from "@/components/app/ui";
import { useToast } from "@/components/ws-toast";
import { REVIEW_LABEL, type ReviewStatus } from "@/lib/signal/review";
import { DIMENSIONS, labelFor } from "@/lib/signal/taxonomy";
import type { ReviewData } from "@/lib/signal/review-server";

const when = (iso: string) => new Date(iso).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const initials = (name: string) => name.split(" ").filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "?";
const muted = { fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5 } as const;

type Step = { to: ReviewStatus; label: string; primary?: boolean; needsApprove?: boolean };
// What a person can sensibly do next from each status. Only these are offered, and only to someone the server will allow.
const NEXT: Partial<Record<ReviewStatus, Step[]>> = {
  assessment_complete: [{ to: "ready_for_review", label: "Mark ready for review", primary: true }, { to: "revision_required", label: "Request revision" }],
  revision_required: [{ to: "awaiting_revised", label: "Mark awaiting revised creative" }, { to: "ready_for_review", label: "Mark ready for review", primary: true }],
  awaiting_revised: [{ to: "ready_for_review", label: "Mark ready for review", primary: true }],
  ready_for_review: [{ to: "approved_for_testing", label: "Approve for testing", primary: true, needsApprove: true }, { to: "revision_required", label: "Request revision" }],
  approved_for_testing: [{ to: "revision_required", label: "Request revision" }],
};

type Activity = { id: string; at: string; actor: string; text: string; note: string | null; kind: "event" | "note" };

// The human side of a creative: where it is in review, who has it, what is left, what has happened. Kept apart from the AI
// assessment on the other tabs, which is Signal's reading and never an approval. Every change goes to the server, which checks
// the person's role and that the creative is in their organisation; the controls shown only reflect what that will allow.
export function ReviewTab({
  assetId,
  data,
  canReview,
  canApprove,
  aiScore,
  outstanding,
  revision,
}: {
  assetId: string;
  data: ReviewData;
  canReview: boolean;
  canApprove: boolean;
  // The AI readiness, shown as a separate fact beside the human status.
  aiScore?: number;
  // Open editing tasks, from the action plan.
  outstanding?: number;
  // Which revision this is ("Original", "Revision 2 of 3").
  revision?: string;
}) {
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

  const reviewer = data.members.find((m) => m.userId === data.reviewerId) ?? null;
  const steps = (NEXT[data.status] ?? []).filter((st) => canReview && (!st.needsApprove || canApprove));

  // One chronological feed of what really happened: status changes, assignments, approvals and notes.
  const eventText = (e: ReviewData["events"][number]) =>
    e.kind === "approval" ? "Approved for testing" : e.kind === "reviewer" ? (e.to ? `Reviewer assigned: ${data.members.find((m) => m.userId === e.to)?.name ?? "a team member"}` : "Reviewer cleared") : `${REVIEW_LABEL[(e.from ?? "assessment_complete") as ReviewStatus] ?? e.from} → ${REVIEW_LABEL[(e.to ?? "assessment_complete") as ReviewStatus] ?? e.to}`;
  const feed: Activity[] = [
    ...data.events.map((e): Activity => ({ id: `e${e.id}`, at: e.at, actor: e.actor, text: eventText(e), note: e.note, kind: "event" })),
    ...data.notes.map((n): Activity => ({ id: `n${n.id}`, at: n.at, actor: n.author, text: n.body, note: null, kind: "note" })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const latest = feed[0] ?? null;

  const resolved = DIMENSIONS.map((d) => ({ d, r: data.classification[d.key] }));
  const known = resolved.filter((x) => x.r?.value);
  const unknown = resolved.filter((x) => !x.r?.value);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Where it stands, who has it, and what to do next. */}
      <Card style={{ padding: 20, gap: 16 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "14px 32px", alignItems: "flex-start", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Human review</span>
            <span style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.2 }}>{REVIEW_LABEL[data.status]}</span>
            {aiScore !== undefined && <span style={{ ...muted, fontSize: 12 }}>The AI readiness ({aiScore}) is Signal’s assessment. It is not an approval.</span>}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: "50%", background: "var(--ws-surface-header)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700 }}>
              {reviewer ? initials(reviewer.name) : "–"}
            </span>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Reviewer</span>
              {canReview ? (
                <select className={s.input} aria-label="Reviewer" value={data.reviewerId ?? ""} disabled={busy} style={{ width: "auto", minWidth: 160 }} onChange={(e) => act({ type: "reviewer", reviewerId: e.target.value || null }, e.target.value ? "Reviewer assigned." : "Reviewer cleared.")}>
                  <option value="">Nobody assigned</option>
                  {data.members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span style={{ fontSize: 14, fontWeight: 600 }}>{reviewer?.name ?? "Nobody assigned"}</span>
              )}
            </div>
          </div>
          <dl style={{ margin: 0, display: "flex", gap: 28, flexWrap: "wrap" }}>
            {outstanding !== undefined && (
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <dt style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Open editing tasks</dt>
                <dd style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{outstanding}</dd>
              </div>
            )}
            {revision && (
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <dt style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Revision</dt>
                <dd style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{revision}</dd>
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 2, maxWidth: 240 }}>
              <dt style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Latest activity</dt>
              <dd style={{ margin: 0, fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{latest ? (latest.kind === "note" ? "Note added" : latest.text) : "None yet"}</dd>
              {latest && <dd style={{ margin: 0, fontSize: 12, color: "var(--ws-ink-45)" }}>{latest.actor} · {when(latest.at)}</dd>}
            </div>
          </dl>
        </div>
        {steps.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid var(--ws-hairline)", paddingTop: 14 }}>
            <input className={s.input} value={statusNote} onChange={(e) => setStatusNote(e.target.value)} maxLength={1000} placeholder="Add a note to this change (optional)" aria-label="Note for this status change" style={{ maxWidth: 520 }} />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {steps.map((st) => (
                <Button key={st.to} variant={st.primary ? "primary" : "ghost"} size="sm" disabled={busy} onClick={() => act({ type: "status", status: st.to, ...(statusNote.trim() ? { note: statusNote } : {}) }, `Marked ${REVIEW_LABEL[st.to].toLowerCase()}.`).then((ok) => ok && setStatusNote(""))}>
                  {st.label}
                </Button>
              ))}
            </div>
          </div>
        )}
        {canReview && !canApprove && data.status === "ready_for_review" && <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Approval for testing needs an admin or owner.</span>}
        {!canReview && <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Your role can look at this creative but not change its review.</span>}
      </Card>

      <div style={{ display: "grid", gap: 20, gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", alignItems: "start" }}>
        {/* What has happened, newest first, with the notes in the same stream. */}
        <Card style={{ padding: 20, gap: 14 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Activity and notes</h3>
          <p style={muted}>Notes are visible to your team only. They never appear on a shared report or a PDF.</p>
          {canReview && (
            <form
              style={{ display: "flex", flexDirection: "column", gap: 8 }}
              onSubmit={async (e) => {
                e.preventDefault();
                if (note.trim() && (await act({ type: "note", body: note, internal: true }, "Note added."))) setNote("");
              }}
            >
              <textarea className={s.input} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={4000} placeholder="Add a note for the team" aria-label="Add a note" style={{ resize: "vertical", height: "auto", padding: 12 }} />
              <div>
                <Button variant="ghost" size="sm" type="submit" disabled={busy || !note.trim()}>
                  Add note
                </Button>
              </div>
            </form>
          )}
          {feed.length === 0 ? (
            <span style={muted}>Nothing yet. Status changes, assignments, approvals and notes appear here as they happen.</span>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 0 }}>
              {feed.map((a) => (
                <li key={a.id} style={{ display: "flex", gap: 10, padding: "10px 0", borderTop: "1px solid var(--ws-hairline)" }}>
                  <span aria-hidden="true" style={{ width: 26, height: 26, flex: "none", borderRadius: "50%", background: "var(--ws-surface-header)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700 }}>
                    {initials(a.actor)}
                  </span>
                  <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: 14, lineHeight: 1.45, whiteSpace: a.kind === "note" ? "pre-wrap" : "normal", fontWeight: a.kind === "event" ? 600 : 400 }}>{a.text}</span>
                    {a.note && <span style={muted}>{a.note}</span>}
                    <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
                      {a.actor} · {a.kind === "note" ? "added a note · " : ""}
                      {when(a.at)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* How the creative is described, as tags; the dropdowns are behind Edit. */}
        <Card style={{ padding: 20, gap: 14 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Classifications</h3>
          {!data.classified && (
            <details style={{ ...muted }}>
              <summary style={{ cursor: "pointer", width: "fit-content" }}>Signal has not described this creative yet. Why?</summary>
              <p style={{ margin: "8px 0 0", maxWidth: 640 }}>
                Either this analysis was made before it did, or an earlier analysis of the same file was reused. Nothing has been guessed. You can{" "}
                <Link href="/signal/opportunities" style={{ fontWeight: 600 }}>
                  classify earlier creative from its saved evidence
                </Link>{" "}
                (the page shows the cost first), or upload the file again as a revision to analyse it afresh, which uses an analysis credit. You can also record your own labels below.
              </p>
            </details>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {known.length === 0 && <span style={muted}>No classifications recorded.</span>}
            {known.map(({ d, r }) => (
              <Chip key={d.key} variant={r?.source === "user" ? "soft" : "outline"} title={`${d.label}: ${r?.source === "user" ? "confirmed by your team" : "inferred by Signal"}`}>
                {labelFor(d.key, r!.value)}
                <span style={{ opacity: 0.6, marginLeft: 6, textTransform: "none", letterSpacing: 0 }}>{r?.source === "user" ? "confirmed" : "inferred"}</span>
              </Chip>
            ))}
          </div>
          {unknown.length > 0 && known.length > 0 && <span style={{ ...muted, fontSize: 12 }}>Not known: {unknown.map(({ d }) => d.label.toLowerCase()).join(", ")}.</span>}

          {canReview && (
            <details style={{ border: "1px solid var(--ws-hairline)", borderRadius: "var(--ws-radius-sm)", padding: "10px 14px" }}>
              <summary style={{ cursor: "pointer", fontSize: 14, fontWeight: 600 }}>Edit classifications</summary>
              <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 12 }}>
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
                          disabled={busy}
                          style={{ flex: 1, minWidth: 0 }}
                          onChange={(e) => act({ type: "classification", dimension: d.key, value: e.target.value || null }, "Saved.")}
                        >
                          <option value="">Not known</option>
                          {d.values.map((v) => (
                            <option key={v.value} value={v.value}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                        {r?.source === "user" && (
                          <button type="button" className={s.iconBtn} title="Back to Signal’s inference" aria-label={`Reset ${d.label} to Signal’s inference`} disabled={busy} onClick={() => act({ type: "classification", dimension: d.key, reset: true }, "Back to Signal’s inference.")}>
                            ↺
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </details>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Your tags</span>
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
          </div>
        </Card>
      </div>
    </div>
  );
}
