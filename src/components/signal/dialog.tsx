"use client";

import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";
import { Icon } from "@/components/app/icons";
import { useDialogFocus } from "@/components/app/use-dialog-focus";
import d from "./dialog.module.css";

// A dialog in Signal's language: a panel over a scrim, a heading, a body and right-aligned actions (secondary first, then the one
// primary). Escape and a click outside close it unless `busy`. Focus moves in on open, stays inside, and returns to the opener on
// close. Normally reached through the shared `Modal`, which swaps to this in Signal; use it directly only outside the shared shell.
export function SignalDialog({ title, onClose, width = 480, busy, footer, children }: { title: string; onClose: () => void; width?: number; busy?: boolean; footer?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialogFocus(ref);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  return (
    <div className={d.overlay} onClick={() => !busy && onClose()}>
      <div ref={ref} className={d.panel} style={{ "--w": `${width}px` } as CSSProperties} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className={d.head}>
          <h2 className={d.title} id={titleId}>
            {title}
          </h2>
          <button type="button" className={d.close} onClick={onClose} disabled={busy} aria-label="Close">
            <Icon name="close" size={14} />
          </button>
        </div>
        <div className={d.body}>{children}</div>
        {footer && <div className={d.foot}>{footer}</div>}
      </div>
    </div>
  );
}
