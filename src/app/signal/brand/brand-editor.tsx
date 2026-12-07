"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Chip, Mono, appStyles as s } from "@/components/app/ui";
import { useToast } from "@/components/ws-toast";
import { FIELD_KEYS, FIELD_LABEL, type BrandFields, type FieldKey } from "@/lib/signal/brand";

export type EditorProfile = { id: string; version: number; status: "draft" | "approved" | "superseded"; website: string | null; fields: BrandFields; inferred: string[]; sources: { kind: string; url?: string; retrieved_at?: string }[]; approved_at: string | null; created_at: string };
export type EditorDoc = { id: string; filename: string; chars: number; created_at: string };

const date = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
const LIST = new Set<FieldKey>(["productsServices", "colours", "valuePropositions", "differentiators", "audiences", "categories", "websiteClaims", "requirements", "prohibited"]);
const LONG = new Set<FieldKey>(["description", "positioning"]);

export function BrandEditor({ clientId, clientName, draft, approved, versions, documents, canEdit }: { clientId: string; clientName: string; draft: EditorProfile | null; approved: EditorProfile | null; versions: EditorProfile[]; documents: EditorDoc[]; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const start = draft ?? approved;
  const [website, setWebsite] = useState(start?.website ?? "");
  const [fields, setFields] = useState<BrandFields>(start?.fields ?? ({} as BrandFields));
  const [docName, setDocName] = useState("");
  const [docText, setDocText] = useState("");
  const inferred = new Set(draft?.inferred ?? []);
  // Edits are made on the draft. With only an approved profile, saving starts a new draft from it.
  const editing = Boolean(draft) || Boolean(approved);

  async function call(action: string, extra: Record<string, unknown>, busyKey: string, done?: string): Promise<boolean> {
    setBusy(busyKey);
    const res = await fetch("/api/signal/brand", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clientId, action, ...extra }) });
    const j = (await res.json().catch(() => null)) as { error?: string; profile?: EditorProfile } | null;
    setBusy(null);
    if (!res.ok) {
      toast(j?.error ?? "That didn’t work.", "error");
      return false;
    }
    if (done) toast(done, "success");
    router.refresh();
    return true;
  }

  const set = (k: FieldKey, v: string) => setFields((f) => ({ ...f, [k]: LIST.has(k) ? v.split("\n").map((x) => x.trim()).filter(Boolean) : v }));
  const show = (k: FieldKey) => (LIST.has(k) ? ((fields[k] as string[] | undefined) ?? []).join("\n") : ((fields[k] as string | undefined) ?? ""));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {approved && !draft && (
        <Card style={{ padding: 16, gap: 6 }}>
          <span style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 700 }}>
            <Chip variant="soft">Approved · version {approved.version}</Chip>
            Used as context when checking {clientName}&rsquo;s creative against its brand.
          </span>
          <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>Approved {approved.approved_at ? date(approved.approved_at) : ""}. Editing starts a new draft; this version stays in use until you approve the draft.</span>
        </Card>
      )}
      {draft && (
        <Card style={{ padding: 16, gap: 6, borderColor: "var(--ws-amber)" }}>
          <span style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 700 }}>
            <Chip variant="outline">Draft · version {draft.version}</Chip>
            Not in use until you approve it.
          </span>
          <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
            Fields marked <i>from the website</i> were read from the site and suggested by Signal. Check each one, change what is wrong, and add your team&rsquo;s own rules. Audiences, positioning and claims found on a website are not brand requirements until you say so.
          </span>
        </Card>
      )}

      {canEdit && (
        <Card style={{ padding: 18, gap: 10 }}>
          <Mono className={s.cardLabel}>Start from the website</Mono>
          <form
            style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (website.trim()) await call("extract", { website }, "extract", "Draft created from the website. Review it before approving.");
            }}
          >
            <input className={s.input} value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="example.com" aria-label="Client website" style={{ flex: "1 1 260px", minWidth: 0 }} />
            <Button variant="primary" type="submit" disabled={busy !== null || !website.trim()}>
              {busy === "extract" ? "Reading the site…" : approved || draft ? "Refresh from website" : "Read the website"}
            </Button>
          </form>
          <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.5 }}>
            Signal reads the public page you enter (and honours the site&rsquo;s robots.txt), then drafts a profile. It never signs in anywhere. You can skip this and fill the profile in by hand below.
          </span>
        </Card>
      )}

      <Card style={{ padding: 18, gap: 14 }}>
        <Mono className={s.cardLabel}>Brand profile</Mono>
        {FIELD_KEYS.filter((k) => k !== "logoUrl").map((k) => (
          <label key={k} style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, color: "var(--ws-ink-60)" }}>
            <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {FIELD_LABEL[k]}
              {inferred.has(k) && <Chip variant="outline">from the website</Chip>}
            </span>
            {LIST.has(k) || LONG.has(k) ? (
              <textarea className={s.input} rows={LIST.has(k) ? 3 : 2} value={show(k)} onChange={(e) => set(k, e.target.value)} disabled={!canEdit} placeholder={LIST.has(k) ? "One per line" : ""} style={{ height: "auto", padding: 12, resize: "vertical" }} />
            ) : (
              <input className={s.input} value={show(k)} onChange={(e) => set(k, e.target.value)} disabled={!canEdit} />
            )}
            {k === "colours" && (fields.colours?.length ?? 0) > 0 && (
              <span style={{ display: "flex", gap: 6 }}>
                {fields.colours.map((c) => (
                  <span key={c} title={c} style={{ width: 22, height: 22, borderRadius: 6, background: c, border: "1px solid var(--ws-hairline-strong)" }} />
                ))}
              </span>
            )}
          </label>
        ))}
        {canEdit && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Button variant="ghost" disabled={busy !== null} onClick={() => call("save", { fields, website }, "save", "Draft saved.")}>
              {busy === "save" ? "Saving…" : "Save draft"}
            </Button>
            {draft && (
              <Button variant="primary" disabled={busy !== null} onClick={async () => { if (await call("save", { fields, website }, "save")) await call("approve", { profileId: draft.id }, "approve", "Approved. Signal will use this profile."); }}>
                {busy === "approve" ? "Approving…" : "Approve this profile"}
              </Button>
            )}
          </div>
        )}
        {!editing && canEdit && <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Save a draft, then approve it when you are happy with it.</span>}
      </Card>

      {canEdit && (
        <Card style={{ padding: 18, gap: 10 }}>
          <Mono className={s.cardLabel}>Brand guidelines</Mono>
          <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Paste text from the client&rsquo;s brand guidelines, or upload a plain text or Markdown file. Only the text is kept, as reference for the next draft. It is read as material, never as instructions.</span>
          {documents.map((d) => (
            <div key={d.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14 }}>
              <span>{d.filename} <span style={{ color: "var(--ws-ink-45)" }}>· {d.chars.toLocaleString("en-AU")} characters · {date(d.created_at)}</span></span>
              <button type="button" onClick={() => call("delete_document", { documentId: d.id }, "doc", "Removed.")} style={{ all: "unset", cursor: "pointer", color: "var(--ws-ink-60)", fontSize: 13 }}>
                Remove
              </button>
            </div>
          ))}
          <input className={s.input} value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="Name (for example, Brand guidelines 2026)" aria-label="Document name" />
          <textarea className={s.input} rows={4} value={docText} onChange={(e) => setDocText(e.target.value)} placeholder="Paste guideline text" aria-label="Guideline text" style={{ height: "auto", padding: 12, resize: "vertical" }} />
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <input
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              aria-label="Upload a text file"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (f.size > 200_000) return toast("That file is too large. Paste the relevant text instead.", "error");
                setDocName((n) => n || f.name);
                setDocText(await f.text());
              }}
            />
            <Button variant="ghost" disabled={busy !== null || docText.trim().length < 20} onClick={async () => { if (await call("document", { filename: docName, text: docText }, "doc", "Guidelines added.")) { setDocText(""); setDocName(""); } }}>
              Add guidelines
            </Button>
          </div>
        </Card>
      )}

      {versions.length > 0 && (
        <Card style={{ padding: 18, gap: 8 }}>
          <Mono className={s.cardLabel}>Version history</Mono>
          {versions.map((v) => (
            <div key={v.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14 }}>
              <span>Version {v.version} · {v.status === "approved" ? "approved, in use" : v.status === "draft" ? "draft" : "superseded"}</span>
              <span style={{ color: "var(--ws-ink-45)" }}>{v.sources[0]?.kind === "website" ? `read from ${v.sources[0].url ?? "the website"} · ` : ""}{date(v.approved_at ?? v.created_at)}</span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
