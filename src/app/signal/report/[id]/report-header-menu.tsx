"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/app/icons";
import { appStyles as s, cx } from "@/components/app/ui";
import { SendToItems } from "@/components/integrations/send-to-menu";
import { RenameDialog } from "../../rename-asset";
import { ExportPdfButton, type PdfOptions } from "./report-pdf";
import { ShareButton } from "./share-button";
import type { ShareState } from "@/lib/signal/shares";

// The report's less-used actions in one place, so the header carries a primary action, sharing, and this, not a row of equal buttons.
// Rename and Export PDF open the same dialogs they always did; Send to lists the connected destinations and CSV export.
export function ReportHeaderMenu({
  assetId,
  filename,
  displayName,
  canRename,
  pdf,
  onOpenRevisions,
  share,
  review,
  onOpenDetails,
}: {
  assetId: string;
  filename: string;
  displayName: string | null;
  canRename: boolean;
  pdf: PdfOptions;
  // Opens the revision history panel. Offered here so a creative with no revisions yet still has a way to it without a permanent tab.
  onOpenRevisions?: () => void;
  // Sharing: offered when this person may create share links. `initial` is the active link, if any.
  share?: { initial: ShareState | null } | null;
  // Analysis status: its current label, and how to open it. Absent before migration 0032.
  review?: { label: string; onOpen: () => void } | null;
  // Opens the analysis details (objective, campaign, scoring method, file).
  onOpenDetails?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [dialog, setDialog] = useState<null | "rename" | "export" | "share">(null);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    setSendOpen(false);
  };
  const choose = (which: "rename" | "export" | "share") => {
    close();
    setDialog(which);
  };

  return (
    <>
      <div ref={ref} style={{ position: "relative" }}>
        <button
          ref={triggerRef}
          type="button"
          className={cx(s.btn, s.btnSm, s.btnGhost)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="More actions"
          onClick={() => {
            setOpen((v) => !v);
            setSendOpen(false);
          }}
          style={{ minWidth: 36, justifyContent: "center" }}
        >
          <Icon name="more" size={16} />
        </button>
        {open && (
          <div className={s.menu} role="menu" aria-label="More actions" style={{ minWidth: 230, right: 0, left: "auto" }}>
            {canRename && (
              <button type="button" role="menuitem" className={s.menuItem} onClick={() => choose("rename")}>
                Rename
              </button>
            )}
            {share && (
              <button type="button" role="menuitem" className={s.menuItem} onClick={() => choose("share")}>
                Share report…
              </button>
            )}
            {review && (
              <button
                type="button"
                role="menuitem"
                className={s.menuItem}
                onClick={() => {
                  close();
                  review.onOpen();
                }}
              >
                <span>Analysis status</span>
                <span style={{ fontSize: 12, color: "var(--ws-ink-60)" }}>{review.label}</span>
              </button>
            )}
            <button type="button" role="menuitem" className={s.menuItem} onClick={() => choose("export")}>
              Export PDF
            </button>
            {onOpenRevisions && (
              <button
                type="button"
                role="menuitem"
                className={s.menuItem}
                onClick={() => {
                  close();
                  onOpenRevisions();
                }}
              >
                Revision history
              </button>
            )}
            {onOpenDetails && (
              <button
                type="button"
                role="menuitem"
                className={s.menuItem}
                onClick={() => {
                  close();
                  onOpenDetails();
                }}
              >
                Analysis details
              </button>
            )}
            <button type="button" role="menuitem" className={s.menuItem} aria-expanded={sendOpen} onClick={() => setSendOpen((v) => !v)}>
              <span>Send to…</span>
              <Icon name={sendOpen ? "chevronDown" : "chevronRight"} size={12} />
            </button>
            {sendOpen && (
              <div style={{ borderTop: "1px solid var(--ws-hairline)", marginTop: 4, paddingTop: 4 }}>
                <SendToItems kind="signal" id={assetId} product="signal" onDone={close} />
              </div>
            )}
          </div>
        )}
      </div>
      {share && <ShareButton assetId={assetId} initial={share.initial} control={{ open: dialog === "share", onClose: () => setDialog(null) }} />}
      {dialog === "rename" && <RenameDialog assetId={assetId} current={displayName} filename={filename} onClose={() => setDialog(null)} />}
      <ExportPdfButton assetId={assetId} filename={filename} options={pdf} control={{ open: dialog === "export", onClose: () => setDialog(null) }} />
    </>
  );
}
