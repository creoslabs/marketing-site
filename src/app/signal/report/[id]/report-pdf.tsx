"use client";

import { useState } from "react";
import { explainRequestError, fetchWithTimeout, readJson, serverMessage } from "@/lib/request";
import { useToast } from "@/components/ws-toast";
import { Button, Mono, appStyles as s } from "@/components/app/ui";
import { Modal } from "@/components/app/modal";
import { Segmented } from "@/components/app/controls";
import { REPORT_MODES, type ReportMode } from "@/app/signal/report-branding";

// What the export dialog needs to know, decided on the server: which branding
// treatments this workspace's plan includes, and the one it last used.
export type PdfOptions = { allowed: ReportMode[]; defaultMode: ReportMode; plan: string; technical: boolean; upgradeTo: string | null };

const MAX_NOTES = 2000;

function slugify(name: string) {
  return name.replace(/\.[^/.]+$/, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "report";
}

// Asks the server for the PDF by asset id. The server builds it from the stored
// analysis, so what's in the file is what's on this page; the only things sent
// are how to brand it and an optional note from the strategist.
export function ExportPdfButton({ assetId, filename, options, size, control }: { assetId: string; filename: string; options: PdfOptions; size?: "sm"; control?: { open: boolean; onClose: () => void } }) {
  const toast = useToast();
  // Normally the button owns the dialog. In the header's overflow menu the menu item opens it instead (`control`), with no trigger drawn here.
  const [ownOpen, setOwnOpen] = useState(false);
  const open = control ? control.open : ownOpen;
  const setOpen = (next: boolean) => (control ? (next ? undefined : control.onClose()) : setOwnOpen(next));
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<ReportMode>(options.defaultMode);
  const [notes, setNotes] = useState("");
  // A concise, light, client-ready report unless asked otherwise.
  const [reportType, setReportType] = useState<"client" | "technical">("client");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [includeEvidence, setIncludeEvidence] = useState(true);

  const choices = REPORT_MODES.filter((m) => options.allowed.includes(m.id));
  const locked = REPORT_MODES.filter((m) => !options.allowed.includes(m.id));

  async function handleExport() {
    setBusy(true);
    try {
      const res = await fetchWithTimeout(
        "/api/signal/report-pdf",
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assetId, mode, notes: notes.trim() || null, reportType, theme, includeEvidence }) },
        90_000
      );
      if (!res.ok) {
        const body = await readJson<{ error?: string }>(res);
        throw new Error(serverMessage(body, res, "Couldn't generate the PDF. Try again, or export the client report, which is quicker."));
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slugify(filename)}${mode === "white_label" ? "" : "-signal"}-${reportType}-report.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setOpen(false);
    } catch (err) {
      toast(explainRequestError(err, "generate the PDF"), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!control && (
        <Button variant="ghost" size={size} icon="download" onClick={() => setOpen(true)}>
          Export PDF
        </Button>
      )}
      {open && (
        <Modal
          title="Export PDF"
          onClose={() => setOpen(false)}
          busy={busy}
          width={520}
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
                Cancel
              </Button>
              <Button variant="primary" onClick={handleExport} disabled={busy}>
                {busy ? "Preparing…" : "Download PDF"}
              </Button>
            </>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
                Report
              </Mono>
              {options.technical ? (
                <Segmented
                  label="Report type"
                  value={reportType}
                  onChange={setReportType}
                  options={[
                    { value: "client", label: "Client report" },
                    { value: "technical", label: "Technical report" },
                  ]}
                />
              ) : (
                <span style={{ fontSize: 14, fontWeight: 600 }}>Assessment report</span>
              )}
              <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>
                {reportType === "client"
                  ? "A concise report to forward to a client or creative team: summary and revision plan."
                  : "The complete analysis for strategists: every criterion, per-placement detail, platform guidance and methodology."}
              </span>
              {!options.technical && options.upgradeTo && (
                <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.45 }}>Detailed technical reports are included with Signal {options.upgradeTo}.</span>
              )}
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
                <Segmented
                  label="Theme"
                  value={theme}
                  onChange={setTheme}
                  options={[
                    { value: "light", label: "Light" },
                    { value: "dark", label: "Dark" },
                  ]}
                />
                <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                  <input type="checkbox" checked={includeEvidence} onChange={(e) => setIncludeEvidence(e.target.checked)} />
                  Include frames and findings
                </label>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
                Branding
              </Mono>
              {choices.length > 1 ? <Segmented label="Branding" value={mode} onChange={setMode} options={choices.map((m) => ({ value: m.id, label: m.label }))} /> : null}
              <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>{choices.find((m) => m.id === mode)?.blurb}</span>
              {locked.length > 0 && (
                <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.45 }}>
                  {locked.map((m) => m.label).join(" and ")} {locked.length === 1 ? "isn’t" : "aren’t"} included in your {options.plan} plan.
                </span>
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label htmlFor="pdf-notes">
                <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
                  Strategist notes · optional
                </Mono>
              </label>
              <textarea
                id="pdf-notes"
                className={s.input}
                rows={5}
                maxLength={MAX_NOTES}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Context for the client: what you'd do next, what to watch, why this matters. Shown in its own section on the report."
                style={{ resize: "vertical", fontFamily: "inherit" }}
              />
              <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
                {notes.length} / {MAX_NOTES}. Not saved; it only goes into this file.
              </span>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
