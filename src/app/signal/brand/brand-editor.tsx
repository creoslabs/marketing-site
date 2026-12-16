"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/app/ui";
import { Disclosure } from "@/components/app/controls";
import { useConfirm } from "@/components/ws-confirm";
import { useToast } from "@/components/ws-toast";
import { Field, ItemList, Panel, PanelHead, Pill, TextArea, TextInput } from "@/components/signal/signal-ui";
import { FIELD_LABEL, type BrandFields, type FieldKey } from "@/lib/signal/brand";
import b from "./brand-editor.module.css";

export type EditorProfile = { id: string; version: number; status: "draft" | "approved" | "superseded"; website: string | null; fields: BrandFields; inferred: string[]; sources: { kind: string; url?: string; retrieved_at?: string }[]; approved_at: string | null; created_at: string };
export type EditorDoc = { id: string; filename: string; chars: number; created_at: string };

// In UTC, as Signal's other dates are: the server and the browser must write the same day, or the page fails to hydrate (React #418).
const date = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const COLOUR_EXAMPLE = "#1a7f4b"; // sg-literal: example text shown in a field, not a style
const LIST = new Set<FieldKey>(["productsServices", "valuePropositions", "differentiators", "audiences", "categories", "websiteClaims", "requirements", "prohibited"]);

// How the profile is grouped on the page. Each group opens on its own; groups with nothing in them stay collapsed.
const SECTIONS: { id: string; title: string; blurb: string; keys: FieldKey[]; stated?: boolean }[] = [
  { id: "identity", title: "Brand identity", blurb: "Who the company is and what it sells.", keys: ["description", "productsServices", "categories"] },
  { id: "audience", title: "Audience", blurb: "Who the brand speaks to. Audiences found on a website are suggestions, not requirements.", keys: ["audiences"] },
  { id: "messaging", title: "Messaging and positioning", blurb: "How the brand talks and what it promises.", keys: ["positioning", "toneOfVoice", "valuePropositions", "differentiators", "websiteClaims"] },
  { id: "requirements", title: "Brand requirements", blurb: "Rules your team states. These are the only things Signal treats as requirements when checking creative.", keys: ["requirements", "prohibited"], stated: true },
];

function BrandField({ k, fields, set, inferred, canEdit }: { k: FieldKey; fields: BrandFields; set: (k: FieldKey, v: string) => void; inferred: Set<string>; canEdit: boolean }) {
  const list = LIST.has(k);
  const value = list ? ((fields[k] as string[] | undefined) ?? []).join("\n") : ((fields[k] as string | undefined) ?? "");
  const long = k === "description" || k === "positioning";
  const label = (
    <span className={b.labelRow}>
      {FIELD_LABEL[k]}
      {inferred.has(k) ? <Pill tone="neutral">From the website</Pill> : value ? <Pill tone="accent">Your team</Pill> : null}
    </span>
  );
  return (
    <div className={b.field}>
      <label className={b.fieldLabel} htmlFor={`brand-${k}`}>
        {label}
      </label>
      {list || long ? <TextArea id={`brand-${k}`} rows={list ? 3 : 2} value={value} disabled={!canEdit} placeholder={list ? "One per line" : ""} onChange={(e) => set(k, e.target.value)} /> : <TextInput id={`brand-${k}`} value={value} disabled={!canEdit} onChange={(e) => set(k, e.target.value)} />}
    </div>
  );
}

// One group of the profile. It opens on its own when something is in it (or when it holds the team's own rules); an empty group stays closed.
function Group({ id, title, blurb, count, children, stated }: { id: string; title: string; blurb: string; count: number; children: React.ReactNode; stated?: boolean }) {
  return (
    <Panel>
      <details open={count > 0 || stated} id={`brand-${id}`} className={b.group}>
        <summary className={b.summary}>
          <span className={b.groupTitle}>{title}</span>
          <Pill tone={count === 0 ? "neutral" : "accent"}>{count === 0 ? "Empty" : `${count} filled`}</Pill>
        </summary>
        <div className={b.groupBody}>
          <p className={b.blurb}>{blurb}</p>
          {children}
        </div>
      </details>
    </Panel>
  );
}

export function BrandEditor({ clientId, clientName, draft, approved, versions, documents, canEdit }: { clientId: string; clientName: string; draft: EditorProfile | null; approved: EditorProfile | null; versions: EditorProfile[]; documents: EditorDoc[]; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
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
  // When the profile was last cleared, if it was and nothing has been saved since.
  const clearedAt = shown ? null : (versions.flatMap((v) => v.sources.filter((x) => x.kind === "cleared").map((x) => x.retrieved_at ?? "")).sort().pop() ?? null);
  const canClear = canEdit && (shown !== null || documents.length > 0);

  // Clear brand profile: every version's brand information and the guideline documents go; analyses already made are untouched.
  async function clearProfile() {
    const ok = await confirm({
      title: `Clear the ${clientName} brand profile?`,
      description:
        "This removes the approved profile, any draft, the details of every earlier version and this workspace’s guideline documents. New analyses in this workspace will run without brand context, as they do for a new workspace. Analyses already made keep their scores and recommendations. This can’t be undone.",
      confirmLabel: "Clear profile",
      danger: true,
    });
    if (!ok) return;
    if (await call("clear", {}, "clear", "Brand profile cleared.")) {
      setFields({} as BrandFields);
      setWebsite("");
      setDocName("");
      setDocText("");
      setPdfNote(null);
    }
  }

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
    <div className={b.editor}>
      <Panel className={b.feature}>
        <PanelHead
          flat
          overline="Status"
          title={draft ? `Draft · version ${draft.version}` : approved ? `Approved · version ${approved.version}` : versions.length > 0 ? "No profile in use" : "No profile yet"}
          sub={shown ? `Updated ${date(shown.created_at)}${approved?.approved_at ? `. Approved ${date(approved.approved_at)}` : ""}.${draft && approved ? ` Version ${approved.version} is still in use.` : ""}` : `${clearedAt ? `Cleared ${date(clearedAt)}. ` : ""}Add a brand profile to give Signal additional context about your products, messaging and brand requirements. You can analyse creatives without one.`}
          action={draft ? <Pill tone="amber">Not in use yet</Pill> : approved ? <Pill tone="good">In use</Pill> : undefined}
        />
        <p className={b.note}>
          {draft
            ? "A draft is not used until you approve it. Fields marked “From the website” were suggested by Signal from the site: check them, change what is wrong, and add your team’s own rules."
            : approved
              ? "This approved profile is what Signal checks creative against. Editing starts a new draft; the approved version stays in use until you approve the new one."
              : "Start from the website, upload the guidelines, or fill it in by hand. Nothing counts until you approve it."}
        </p>
      </Panel>

      {problem && (
        <p className={b.problem} role="alert">
          {problem}
        </p>
      )}

      {canEdit && (
        <Panel>
          <form
            className={b.websiteForm}
            onSubmit={async (e) => {
              e.preventDefault();
              if (website.trim()) await call("extract", { website }, "extract", "Draft created from the website. Review it before approving.");
            }}
          >
            <Field label="Client website" htmlFor="brand-website" hint="Signal reads the one public page you enter, respects the site’s robots.txt and never signs in. Page text is treated as reference material, not instructions.">
              <TextInput id="brand-website" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Client website, such as example.com" />
            </Field>
            <Button variant="primary" type="submit" disabled={busy !== null || !website.trim()}>
              {busy === "extract" ? "Reading the site…" : shown ? "Refresh from website" : "Draft from website"}
            </Button>
          </form>
        </Panel>
      )}

      {SECTIONS.map((sec) => (
        <Group key={sec.id} id={sec.id} title={sec.title} blurb={sec.blurb} count={countOf(sec.keys)} stated={sec.stated}>
          {sec.keys.map((k) => (
            <BrandField key={k} k={k} fields={fields} set={set} inferred={inferred} canEdit={canEdit} />
          ))}
        </Group>
      ))}

      <Group id="visual" title="Visual guidelines" blurb="Colours and logo. Colours found on a website are what its own styles declare." count={(colours.length ? 1 : 0) + (fields.logoUrl ? 1 : 0)}>
        <div className={b.swatches}>
          {colours.length === 0 && <span className={b.muted}>No colours yet.</span>}
          {colours.map((c) => (
            <span key={c} className={b.swatch}>
              <span aria-hidden="true" className={b.swatchDot} style={{ background: c }} />
              {c}
              {inferred.has("colours") && <span className={b.muted}>from the website</span>}
              {canEdit && (
                <button type="button" aria-label={`Remove ${c}`} className={b.swatchRemove} onClick={() => setFields((f) => ({ ...f, colours: (f.colours ?? []).filter((x) => x !== c) }))}>
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
        {canEdit && (
          <div className={b.inline}>
            <TextInput
              value={colour}
              onChange={(e) => setColour(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addColour();
                }
              }}
              placeholder={COLOUR_EXAMPLE}
              aria-label="Add a brand colour"
              className={b.colourInput}
            />
            <Button variant="ghost" size="sm" onClick={addColour}>
              Add colour
            </Button>
          </div>
        )}
        {fields.logoUrl && (
          <div className={b.inline}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the client's own public logo address, shown as found */}
            <img src={fields.logoUrl} alt="Logo found on the website" referrerPolicy="no-referrer" className={b.logo} />
            <span className={b.muted}>Found on the website. Not used to check creative yet.</span>
            {canEdit && (
              <Button variant="link" size="sm" aria-label="Remove the logo" onClick={() => setFields((f) => ({ ...f, logoUrl: "" }))}>
                Remove
              </Button>
            )}
          </div>
        )}
      </Group>

      <Group id="sources" title="Source documents" blurb="Brand guidelines to draw on. Only text is kept, as reference for the next draft." count={documents.length}>
        <ItemList
          empty="No documents yet."
          items={documents.map((d) => ({
            key: d.id,
            label: d.filename,
            detail: (
              <span className={b.docDetail}>
                {d.chars.toLocaleString("en-AU")} characters · {date(d.created_at)}
                {canEdit && (
                  <Button variant="link" size="sm" onClick={() => call("delete_document", { documentId: d.id }, "doc", "Removed.")}>
                    Remove
                  </Button>
                )}
              </span>
            ),
          }))}
        />
        {canEdit && (
          <>
            <Field label="Upload a PDF or text file" htmlFor="brand-upload">
              <input
                id="brand-upload"
                type="file"
                className={b.file}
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
            </Field>
            {busy === "pdf" && <span className={b.muted}>Reading the PDF…</span>}
            {pdfNote && (
              <p className={pdfNote.tone === "warn" ? b.warn : b.muted} role="status">
                {pdfNote.text}
              </p>
            )}
            <Field label="Name (for pasted text)" htmlFor="brand-doc-name">
              <TextInput id="brand-doc-name" value={docName} onChange={(e) => setDocName(e.target.value)} />
            </Field>
            <Field label="Guideline text" htmlFor="brand-doc-text" hint="PDFs are read from their text layer only. A PDF made of images (scans or exported pages) can’t be read, and Signal will say so rather than guess. The next “Refresh from website” also draws on your documents.">
              <TextArea id="brand-doc-text" rows={3} value={docText} onChange={(e) => setDocText(e.target.value)} placeholder="Paste guideline text" />
            </Field>
            <div>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy !== null || docText.trim().length < 20}
                onClick={async () => {
                  if (await call("document", { filename: docName, text: docText }, "doc", "Guidelines added.")) {
                    setDocText("");
                    setDocName("");
                  }
                }}
              >
                Add pasted text
              </Button>
            </div>
          </>
        )}
      </Group>

      {canEdit && (
        // A dock that floats above the form and stays in reach while it scrolls.
        <div className={b.dock}>
          {canClear && (
            <Button variant="linkDanger" disabled={busy !== null} onClick={clearProfile}>
              {busy === "clear" ? "Clearing…" : "Clear profile"}
            </Button>
          )}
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
        <Panel>
          <Disclosure summary={`Version history (${versions.length})`}>
            <ItemList
              empty=""
              items={versions.map((v) => ({
                key: v.id,
                label: `Version ${v.version} · ${v.status === "approved" ? "approved, in use" : v.status === "draft" ? "draft" : v.sources.some((x) => x.kind === "cleared") ? "cleared" : "superseded"}`,
                detail: `${v.sources.some((x) => x.kind === "website") ? "Read from the website · " : ""}${date(v.approved_at ?? v.created_at)}`,
              }))}
            />
          </Disclosure>
        </Panel>
      )}
    </div>
  );
}
