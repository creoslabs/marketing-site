"use client";

import { useState } from "react";
import { useToast } from "@/components/ws-toast";
import { Button, Mono, appStyles as s } from "@/components/app/ui";
import { Modal } from "@/components/app/modal";
import { Segmented } from "@/components/app/controls";
import { REPORT_MODES, type ReportMode } from "@/app/signal/report-branding";

// What the export dialog needs to know, decided on the server: which branding
// treatments this workspace's plan includes, and the one it last used.
export type PdfOptions = { allowed: ReportMode[]; defaultMode: ReportMode; plan: string };

const MAX_NOTES = 2000;

function slugify(name: string) {
  return name.replace(/\.[^/.]+$/, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "report";
}

// Asks the server for the PDF by asset id. The server builds it from the stored
// analysis, so what's in the file is what's on this page; the only things sent
// are how to brand it and an optional note from the strategist.
export function ExportPdfButton({ assetId, filename, options }: { assetId: string; filename: string; options: PdfOptions }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<ReportMode>(options.defaultMode);
  const [notes, setNotes] = useState("");

  const choices = REPORT_MODES.filter((m) => options.allowed.includes(m.id));
  const locked = REPORT_MODES.filter((m) => !options.allowed.includes(m.id));

  async function handleExport() {
    setBusy(true);
    try {
      const res = await fetch("/api/signal/report-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId, mode, notes: notes.trim() || null }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error ?? "Could not generate the PDF.");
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
      toast(err instanceof Error ? err.message : "Couldn't generate the PDF.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="ghost" icon="download" onClick={() => setOpen(true)}>
        Export PDF
      </Button>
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
