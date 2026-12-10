"use client";

import { useEffect, useRef, useState } from "react";
import { explainRequestError, fetchWithTimeout, readJson, serverMessage } from "@/lib/request";
import { useToast } from "@/components/ws-toast";
import { Button } from "@/components/app/ui";
import { Modal } from "@/components/app/modal";
import { ActionButton, Callout, Checkbox, OptionCard } from "@/components/signal/signal-ui";
import { REPORT_MODES, type ReportMode } from "@/app/signal/report-branding";
import d from "./report-pdf.module.css";

// What the export dialog needs to know, decided on the server: which branding
// treatments this workspace's plan includes, and the one it last used.
export type PdfOptions = { allowed: ReportMode[]; defaultMode: ReportMode; plan: string; technical: boolean; upgradeTo: string | null };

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
  const [includeEvidence, setIncludeEvidence] = useState(true);
  // One report: the concise, light, client-ready one. Strategist notes and the technical report are not offered here.
  const body = useRef<HTMLDivElement>(null);
  // Modal does not move focus into a dialog yet (D11): put it on the chosen branding so the keyboard starts in the right place.
  useEffect(() => {
    if (open) body.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
  }, [open]);


  async function handleExport() {
    setBusy(true);
    try {
      const res = await fetchWithTimeout(
        "/api/signal/report-pdf",
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assetId, mode, notes: null, reportType: "client", theme: "light", includeEvidence }) },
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
      a.download = `${slugify(filename)}${mode === "white_label" ? "" : "-signal"}-report.pdf`;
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
          width={480}
          footer={
            <div className={d.foot}>
              <ActionButton variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
                Cancel
              </ActionButton>
              <ActionButton onClick={handleExport} disabled={busy}>
                {busy ? "Preparing…" : "Download PDF"}
              </ActionButton>
            </div>
          }
        >
          <div className={d.body} ref={body}>
            <div>
              <p className={d.overline}>EXPORT SETTINGS</p>
              <p className={d.lede}>A client-ready report: the summary, the findings and a revision plan.</p>
            </div>
            <hr className={d.rule} />
            <div className={d.group} role="radiogroup" aria-labelledby="pdf-branding">
              <h3 className={d.groupTitle} id="pdf-branding">
                Branding
              </h3>
              <div className={d.options}>
                {REPORT_MODES.map((m) => {
                  const allowed = options.allowed.includes(m.id);
                  return (
                    <OptionCard
                      key={m.id}
                      name="pdf-branding"
                      checked={mode === m.id}
                      disabled={!allowed}
                      onSelect={() => setMode(m.id)}
                      title={m.label}
                      note={allowed ? m.blurb : `${m.blurb} Not included in your ${options.plan} plan.`}
                    />
                  );
                })}
              </div>
            </div>
            <Checkbox checked={includeEvidence} onChange={(e) => setIncludeEvidence(e.target.checked)}>
              Include frames and findings
            </Checkbox>
            <Callout tone="amber" title="Matches this report">
              The file is built from the stored analysis, in a light, print-ready layout.
            </Callout>
          </div>
        </Modal>
      )}
    </>
  );
}
