"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Chip, appStyles as s } from "@/components/app/ui";
import { Icon } from "@/components/app/icons";
import { useToast } from "@/components/ws-toast";
import { FIELD_LABEL, type BrandFields, type FieldKey } from "@/lib/signal/brand";

export type EditorProfile = { id: string; version: number; status: "draft" | "approved" | "superseded"; website: string | null; fields: BrandFields; inferred: string[]; sources: { kind: string; url?: string; retrieved_at?: string }[]; approved_at: string | null; created_at: string };
export type EditorDoc = { id: string; filename: string; chars: number; created_at: string };

// The editor copies the saved profile into form state once, when it mounts. A fresh draft arriving from the server (after "Draft from
// website", a refresh or a PDF) must therefore mount a fresh editor, or the form keeps showing what was there before and the new
// fields never appear. This key changes exactly when the saved content does, and not when only the person's unsaved typing does.
export function brandEditorKey(p: Pick<EditorProfile, "id" | "version" | "website" | "fields" | "inferred" | "sources"> | null | undefined): string {
  if (!p) return "none";
  const text = JSON.stringify([p.website, p.fields, p.inferred, p.sources.length]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `${p.id}:${p.version}:${(h >>> 0).toString(36)}`;
}

const date = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
const LIST = new Set<FieldKey>(["productsServices", "valuePropositions", "differentiators", "audiences", "categories", "websiteClaims", "requirements", "prohibited"]);

// How the profile is grouped on the page. Each group opens on its own; groups with nothing in them stay collapsed.
const SECTIONS: { id: string; title: string; blurb: string; keys: FieldKey[]; stated?: boolean }[] = [
  { id: "identity", title: "Brand identity", blurb: "Who the company is and what it sells.", keys: ["description", "productsServices", "categories"] },
  { id: "audience", title: "Audience", blurb: "Who the brand speaks to. Audiences found on a website are suggestions, not requirements.", keys: ["audiences"] },
  { id: "messaging", title: "Messaging and positioning", blurb: "How the brand talks and what it promises.", keys: ["positioning", "toneOfVoice", "valuePropositions", "differentiators", "websiteClaims"] },
  { id: "requirements", title: "Brand requirements", blurb: "Rules your team states. These are the only things Signal treats as requirements when checking creative.", keys: ["requirements", "prohibited"], stated: true },
];

function Field({ k, fields, set, inferred, canEdit }: { k: FieldKey; fields: BrandFields; set: (k: FieldKey, v: string) => void; inferred: Set<string>; canEdit: boolean }) {
  const list = LIST.has(k);
  const value = list ? ((fields[k] as string[] | undefined) ?? []).join("\n") : ((fields[k] as string | undefined) ?? "");
  const long = k === "description" || k === "positioning";
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, color: "var(--ws-ink-60)" }}>
      <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {FIELD_LABEL[k]}
        {inferred.has(k) ? <Chip variant="outline">from the website</Chip> : value ? <Chip variant="soft">your team</Chip> : null}
      </span>
      {list || long ? (
        <textarea className={s.input} rows={list ? 3 : 2} value={value} disabled={!canEdit} placeholder={list ? "One per line" : ""} onChange={(e) => set(k, e.target.value)} style={{ height: "auto", padding: 12, resize: "vertical" }} />
      ) : (
        <input className={s.input} value={value} disabled={!canEdit} onChange={(e) => set(k, e.target.value)} />
      )}
    </label>
  );
}

function Section({ id, title, blurb, count, children, stated }: { id: string; title: string; blurb: string; count: number; children: React.ReactNode; stated?: boolean }) {
  return (
    <details open={count > 0 || stated} style={{ borderRadius: "var(--ws-radius)", background: "var(--ws-surface)", border: `1px solid ${stated ? "var(--ws-accent-tint-border)" : "var(--ws-hairline)"}` }} id={`brand-${id}`}>
      <summary style={{ cursor: "pointer", listStyle: "none", padding: "14px 18px", display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{title}</span>
        <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>{count === 0 ? "Empty" : `${count} filled`}</span>
      </summary>
      <div style={{ padding: "0 18px 18px", display: "flex", flexDirection: "column", gap: 14 }}>
        <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>{blurb}</span>
        {children}
      </div>
    </details>
  );
}

export function BrandEditor({ clientId, clientName, draft, approved, versions, documents, canEdit }: { clientId: string; clientName: string; draft: EditorProfile | null; approved: EditorProfile | null; versions: EditorProfile[]; documents: EditorDoc[]; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const start = draft ?? approved;
  const [website, setWebsite] = useState(start?.website ?? "");
  const [fields, setFields] = useState<BrandFields>(start?.fields ?? ({} as BrandFields));
  const [colour, setColour] = useState("");
  const [docName, setDocName] = useState("");
  const [docText, setDocText] = useState("");
  const [pdfNote, setPdfNote] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  // The last failure stays on the page: a toast alone is easy to miss.
  const [problem, setProblem] = useState<string | null>(null);
  const inferred = new Set(draft?.inferred ?? []);
  const shown = draft ?? approved;

  async function call(action: string, extra: Record<string, unknown>, busyKey: string, done?: string): Promise<boolean> {
    setBusy(busyKey);
    setProblem(null);
    const res = await fetch("/api/signal/brand", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clientId, action, ...extra }) });
    const j = (await res.json().catch(() => null)) as { error?: string } | null;
    setBusy(null);
    if (!res.ok) {
      setProblem(j?.error ?? "That didn’t work.");
      return false;
    }
    if (done) toast(done, "success");
    router.refresh();
    return true;
  }

  async function uploadPdf(file: File) {
    setBusy("pdf");
    setProblem(null);
    setPdfNote(null);
    const form = new FormData();
    form.set("clientId", clientId);
    form.set("file", file);
    const res = await fetch("/api/signal/brand/pdf", { method: "POST", body: form });
    const j = (await res.json().catch(() => null)) as { error?: string; note?: string; status?: string } | null;
    setBusy(null);
    if (!res.ok) return setProblem(j?.error ?? "That PDF couldn’t be added.");
    setPdfNote({ tone: j?.status === "partial" ? "warn" : "ok", text: `${file.name}: ${j?.note ?? "Added."}` });
    router.refresh();
  }

  const set = (k: FieldKey, v: string) => setFields((f) => ({ ...f, [k]: LIST.has(k) ? v.split("\n").map((x) => x.trim()).filter(Boolean) : v }));
  const countOf = (keys: FieldKey[]) => keys.filter((k) => (Array.isArray(fields[k]) ? (fields[k] as string[]).length > 0 : Boolean(fields[k]))).length;
  const colours = fields.colours ?? [];
  const addColour = () => {
    const c = colour.trim().toLowerCase().replace(/^([0-9a-f]{6})$/, "#$1");
    if (!/^#[0-9a-f]{6}$/.test(c)) return setProblem("Enter a colour as six hex digits, such as #1a7f4b.");
    setProblem(null);
    setFields((f) => ({ ...f, colours: [...new Set([...(f.colours ?? []), c])].slice(0, 8) }));
    setColour("");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 980 }}>
      <Card style={{ padding: 16, gap: 8, borderColor: draft ? "var(--ws-amber)" : undefined }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          {draft ? <Chip variant="outline">Draft · version {draft.version}</Chip> : approved ? <Chip variant="soft">Approved · version {approved.version}</Chip> : <Chip variant="outline">No profile yet</Chip>}
          {draft && approved && <Chip variant="soft">Version {approved.version} still in use</Chip>}
          <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
            {shown ? `Updated ${date(shown.created_at)}${approved?.approved_at ? `. Approved ${date(approved.approved_at)}` : ""}.` : `Add a profile for ${clientName} to check its creative against the brand.`}
          </span>
        </div>
        <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
          {draft
            ? "A draft is not used until you approve it. Fields marked “from the website” were suggested by Signal from the site: check them, change what is wrong, and add your team’s own rules."
            : approved
              ? "This approved profile is what Signal checks creative against. Editing starts a new draft; the approved version stays in use until you approve the new one."
              : "Start from the website, upload the guidelines, or fill it in by hand. Nothing counts until you approve it."}
        </span>
      </Card>

      {problem && (
        <div role="alert" style={{ padding: "12px 16px", borderRadius: "var(--ws-radius)", border: "1px solid var(--ws-error)", background: "var(--ws-error-tint)", fontSize: 14, lineHeight: 1.5 }}>
          {problem}
        </div>
      )}

      {canEdit && (
        <Card style={{ padding: 16, gap: 10 }}>
          <form
            style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (website.trim()) await call("extract", { website }, "extract", "Draft created from the website. Review it before approving.");
            }}
          >
            <input className={s.input} value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Client website, such as example.com" aria-label="Client website" style={{ flex: "1 1 260px", minWidth: 0 }} />
            <Button variant="primary" type="submit" disabled={busy !== null || !website.trim()}>
              {busy === "extract" ? "Reading the site…" : shown ? "Refresh from website" : "Draft from website"}
            </Button>
          </form>
          <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.5 }}>Signal reads the one public page you enter, respects the site’s robots.txt and never signs in. Page text is treated as reference material, not instructions.</span>
        </Card>
      )}

      {SECTIONS.map((sec) => (
        <Section key={sec.id} id={sec.id} title={sec.title} blurb={sec.blurb} count={countOf(sec.keys)} stated={sec.stated}>
          {sec.keys.map((k) => (
            <Field key={k} k={k} fields={fields} set={set} inferred={inferred} canEdit={canEdit} />
          ))}
        </Section>
      ))}

      <Section id="visual" title="Visual guidelines" blurb="Colours and logo. Colours found on a website are what its own styles declare." count={(colours.length ? 1 : 0) + (fields.logoUrl ? 1 : 0)}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          {colours.length === 0 && <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>No colours yet.</span>}
          {colours.map((c) => (
            <span key={c} style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "4px 10px 4px 4px", borderRadius: 999, border: "1px solid var(--ws-hairline-strong)", fontSize: 13 }}>
              <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: 999, background: c, border: "1px solid var(--ws-hairline-strong)" }} />
              {c}
              {inferred.has("colours") && <span style={{ fontSize: 11, color: "var(--ws-ink-45)" }}>from the website</span>}
              {canEdit && (
                <button type="button" aria-label={`Remove ${c}`} onClick={() => setFields((f) => ({ ...f, colours: (f.colours ?? []).filter((x) => x !== c) }))} style={{ all: "unset", cursor: "pointer", color: "var(--ws-ink-45)", padding: "0 2px" }}>
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
        {canEdit && (
          <div style={{ display: "flex", gap: 8 }}>
            <input className={s.input} value={colour} onChange={(e) => setColour(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addColour(); } }} placeholder="#1a7f4b" aria-label="Add a brand colour" style={{ width: 160 }} />
            <Button variant="ghost" size="sm" onClick={addColour}>
              Add colour
            </Button>
          </div>
        )}
        {fields.logoUrl && (
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the client's own public logo address, shown as found */}
            <img src={fields.logoUrl} alt="Logo found on the website" referrerPolicy="no-referrer" style={{ height: 40, maxWidth: 160, objectFit: "contain", background: "#fff", borderRadius: 6, padding: 4 }} />
            <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Found on the website. Not used to check creative yet.</span>
          </div>
        )}
      </Section>

      <Section id="sources" title="Source documents" blurb="Brand guidelines to draw on. Only text is kept, as reference for the next draft." count={documents.length}>
        {documents.length === 0 && <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>No documents yet.</span>}
        {documents.map((d) => (
          <div key={d.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14 }}>
            <span>
              {d.filename} <span style={{ color: "var(--ws-ink-45)" }}>· {d.chars.toLocaleString("en-AU")} characters · {date(d.created_at)}</span>
            </span>
            {canEdit && (
              <button type="button" onClick={() => call("delete_document", { documentId: d.id }, "doc", "Removed.")} style={{ all: "unset", cursor: "pointer", color: "var(--ws-ink-60)", fontSize: 13 }}>
                Remove
              </button>
            )}
          </div>
        ))}
        {canEdit && (
          <>
            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, color: "var(--ws-ink-60)" }}>
              Upload a PDF or text file
              <input
                type="file"
                accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                disabled={busy !== null}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") return uploadPdf(f);
                  if (f.size > 200_000) return setProblem("That file is too large. Paste the relevant text instead.");
                  setDocName(f.name);
                  setDocText(await f.text());
                }}
              />
            </label>
            {busy === "pdf" && <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>Reading the PDF…</span>}
            {pdfNote && (
              <div role="status" style={{ fontSize: 13, lineHeight: 1.5, color: pdfNote.tone === "warn" ? "var(--ws-amber)" : "var(--ws-ink-60)" }}>
                {pdfNote.text}
              </div>
            )}
            <input className={s.input} value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="Name (for pasted text)" aria-label="Document name" />
            <textarea className={s.input} rows={3} value={docText} onChange={(e) => setDocText(e.target.value)} placeholder="Or paste guideline text" aria-label="Guideline text" style={{ height: "auto", padding: 12, resize: "vertical" }} />
            <div>
              <Button variant="ghost" size="sm" disabled={busy !== null || docText.trim().length < 20} onClick={async () => { if (await call("document", { filename: docName, text: docText }, "doc", "Guidelines added.")) { setDocText(""); setDocName(""); } }}>
                Add pasted text
              </Button>
            </div>
            <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.5 }}>PDFs are read from their text layer only. A PDF made of images (scans or exported pages) can’t be read, and Signal will say so rather than guess. The next “Refresh from website” also draws on your documents.</span>
          </>
        )}
      </Section>

      {canEdit && (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", position: "sticky", bottom: 12 }}>
          <Button variant="ghost" disabled={busy !== null} onClick={() => call("save", { fields, website }, "save", "Draft saved.")}>
            {busy === "save" ? "Saving…" : draft ? "Save draft" : approved ? "Save as a new draft" : "Save draft"}
          </Button>
          {draft && (
            <Button
              variant="primary"
              disabled={busy !== null}
              onClick={async () => {
                if (await call("save", { fields, website }, "save")) await call("approve", { profileId: draft.id }, "approve", "Approved. Signal will check creative against this profile.");
              }}
            >
              {busy === "approve" ? "Approving…" : "Approve this profile"}
            </Button>
          )}
        </div>
      )}

      {versions.length > 0 && (
        <details style={{ fontSize: 14 }}>
          <summary style={{ cursor: "pointer", color: "var(--ws-ink-60)" }}>
            <Icon name="chevronDown" size={12} /> Version history ({versions.length})
          </summary>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: 10 }}>
            {versions.map((v) => (
              <div key={v.id} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span>Version {v.version} · {v.status === "approved" ? "approved, in use" : v.status === "draft" ? "draft" : "superseded"}</span>
                <span style={{ color: "var(--ws-ink-45)" }}>{v.sources.some((x) => x.kind === "website") ? "read from the website · " : ""}{date(v.approved_at ?? v.created_at)}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
