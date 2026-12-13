"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { createPortal } from "react-dom";
import { Modal } from "@/components/app/modal";

// The shared Modal, drawn at the Outlier theme root (the closest `.ws`) instead of where it is opened. A dialog opened from a button
// inside a cream feature card would otherwise inherit the card's re-pointed ink and fills (dark text on the dark dialog panel).
// It also remembers the button that opened it: the dialogs' autoFocus fields take focus before the shared focus hook can record the
// opener, so without this, focus falls to the page body on close.
export function OutlierModal(props: ComponentProps<typeof Modal>) {
  const anchor = useRef<HTMLSpanElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [root, setRoot] = useState<Element | null>(null);

  useLayoutEffect(() => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setRoot(anchor.current?.closest(".ws") ?? document.body);
  }, []);

  useEffect(
    () => () => {
      const el = opener.current;
      if (el?.isConnected && (!document.activeElement || document.activeElement === document.body)) el.focus();
    },
    [],
  );

  return (
    <>
      <span ref={anchor} hidden />
      {root && createPortal(<Modal {...props} />, root)}
    </>
  );
}
