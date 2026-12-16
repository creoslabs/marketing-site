"use client";

import { useState } from "react";
import { Disclosure } from "@/components/app/controls";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Card, Chip, appStyles as s } from "@/components/app/ui";
import { useToast } from "@/components/ws-toast";
import { REVIEW_LABEL, normaliseStatus, type ReviewStatus } from "@/lib/signal/review";
import { DIMENSIONS, labelFor } from "@/lib/signal/taxonomy";
import type { ReviewData } from "@/lib/signal/review-server";
import { momentLabel } from "../../dates";
import { useViewerZone } from "../../use-viewer-zone";

const initials = (name: string) => name.split(" ").filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "?";
const muted = { fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5 } as const;

type Activity = { id: string; at: string; actor: string; text: string; note: string | null; kind: "event" | "note" };

// Marks the analysis complete, or reopens it. The one decision a person makes about a creative: done when they are happy with the
// score and its trade-offs. The server checks the person's role and that the creative is in their organisation; the button only
// reflects what that will allow.
export function useStatusAction(assetId: string) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function setStatus(status: ReviewStatus): Promise<boolean> {
    setBusy(true);
    const res = await fetch(`/api/signal/assets/${assetId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "status", status }) });
    const j = (await res.json().catch(() => null)) as { error?: string } | null;
    setBusy(false);
    if (!res.ok) {
      toast(j?.error ?? "That didn’t save.", "error");
      return false;
    }
    toast(status === "analysis_complete" ? "Analysis marked complete." : "Reopened.", "success");
    router.refresh();
    return true;
  }
  return { busy, setStatus };
}

// The status panel: where this creative stands, what is left, what has happened, and how it is described. Kept apart from the AI
// assessment on the other tabs, which is Signal's reading and never a sign-off.
export function ReviewTab({
  assetId,
  data,
  canReview,
  outstanding,
  revision,
}: {
  assetId: string;
  data: ReviewData;
  canReview: boolean;
  // Open editing tasks, from the action plan.
  outstanding?: number;
  // Which revision this is ("Original", "Revision 2 of 3").
  revision?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  // Times of day are the viewer's, so they are written once the page has mounted; the server's HTML carries the UTC time, marked UTC
  // (dates.ts, rule 2).
  const zone = useViewerZone();
  const when = (iso: string) => momentLabel(iso, zone);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [tag, setTag] = useState("");
  const status = useStatusAction(assetId);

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

  const complete = data.status === "analysis_complete";
  const completedBy = complete ? data.events.find((e) => normaliseStatus(e.to) === "analysis_complete") : null;

  // One chronological feed of what really happened: status changes and notes.
  const eventText = (e: ReviewData["events"][number]) => (normaliseStatus(e.to) === "analysis_complete" ? "Marked review complete" : "Reopened");
  const feed: Activity[] = [
    ...data.events.map((e): Activity => ({ id: `e${e.id}`, at: e.at, actor: e.actor, text: eventText(e), note: e.note, kind: "event" })),
    ...data.notes.map((n): Activity => ({ id: `n${n.id}`, at: n.at, actor: n.author, text: n.body, note: null, kind: "note" })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  const resolved = DIMENSIONS.map((d) => ({ d, r: data.classification[d.key] }));
  const known = resolved.filter((x) => x.r?.value);
  const unknown = resolved.filter((x) => !x.r?.value);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Where it stands, and the one thing to do about it. */}
      <Card style={{ padding: 20, gap: 14 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "14px 32px", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: 520 }}>
            <span style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.2 }}>{REVIEW_LABEL[data.status]}</span>
            <span style={{ ...muted, fontSize: 13 }}>
              {complete
                ? completedBy
                  ? `Marked complete by ${completedBy.actor} · ${when(completedBy.at)}.`
                  : "Marked complete by your team."
                : "Fix what the report flags, upload a revision, and mark the review complete when you’re happy with the creative and its trade-offs."}
            </span>
          </div>
          {canReview && (
            <Button variant={complete ? "ghost" : "primary"} size="sm" disabled={status.busy} onClick={() => status.setStatus(complete ? "in_progress" : "analysis_complete")}>
              {complete ? "Reopen" : "Mark review complete"}
            </Button>
          )}
        </div>
        {(outstanding !== undefined || revision) && (
          <dl style={{ margin: 0, display: "flex", gap: 28, flexWrap: "wrap", borderTop: "1px solid var(--ws-hairline)", paddingTop: 14 }}>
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
          </dl>
        )}
        {!canReview && <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Your role can look at this creative but not change its status.</span>}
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
            <span style={muted}>Nothing yet. Status changes and notes appear here as they happen.</span>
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
            <Disclosure inline style={{ ...muted }} summary="Signal has not described this creative yet. Why?">
              <p style={{ margin: "8px 0 0", maxWidth: 640 }}>
                Either this analysis was made before it did, or an earlier analysis of the same file was reused. Nothing has been guessed. You can{" "}
                <Link href="/signal/opportunities" style={{ fontWeight: 600 }}>
                  classify earlier creative from its saved evidence
                </Link>{" "}
                (the page shows the cost first), or upload the file again as a revision to analyse it afresh, which uses an analysis credit. You can also record your own labels below.
              </p>
            </Disclosure>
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
            <Disclosure style={{ border: "1px solid var(--ws-hairline)", borderRadius: "var(--ws-radius-sm)", padding: "10px 14px" }} summaryStyle={{ fontSize: 14, fontWeight: 600 }} summary="Edit classifications">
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
            </Disclosure>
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
