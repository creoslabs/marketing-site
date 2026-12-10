"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import styles from "./app.module.css";
import { Icon } from "./icons";
import { useDialogSkin } from "./dialog-skin";
import { useDialogFocus } from "./use-dialog-focus";
import { SignalDialog } from "@/components/signal/dialog";

// Centered dialog: title bar with close, scrolling body, optional footer. In Signal it is drawn as the Signal dialog; Outlier keeps this one.
export function Modal(props: ModalProps) {
  const skin = useDialogSkin();
  return skin === "signal" ? <SignalDialog {...props} /> : <LegacyModal {...props} />;
}

type ModalProps = { title: string; onClose: () => void; width?: number; busy?: boolean; footer?: ReactNode; children: ReactNode };

function LegacyModal({
  title,
  onClose,
  width = 480,
  busy,
  footer,
  children,
}: {
  title: string;
  onClose: () => void;
  width?: number;
  busy?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useDialogFocus(panel);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  return (
    <div className={styles.overlay} onClick={() => !busy && onClose()}>
      <div
        ref={panel}
        tabIndex={-1}
        className={styles.modal}
        style={{ "--w": `${width}px` } as CSSProperties}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.modalHead}>
          <h2 className={styles.modalTitle}>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className={styles.iconBtn} style={{ width: 32, height: 32 }} disabled={busy}>
            <Icon name="close" size={14} />
          </button>
        </div>
        <div className={styles.modalBody}>{children}</div>
        {footer && <div className={styles.modalFoot}>{footer}</div>}
      </div>
    </div>
  );
}
