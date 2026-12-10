"use client";

import { ToastProvider } from "./ws-toast";
import { ConfirmProvider } from "./ws-confirm";
import { CommandPaletteProvider } from "./ws-command-palette";
import { DialogSkinProvider, type DialogSkin } from "./app/dialog-skin";

// Mounted once inside each product's .ws root (Workspace/Outlier/Signal
// layouts) so toast() and confirm() replace window.alert()/confirm() —
// native dialogs read as an unfinished prototype, not a real product — and
// so Cmd/Ctrl+K opens a real command palette everywhere.
// `skin` is the look of dialogs, toasts and confirms: Signal's by default, "legacy" for Outlier.
export function WsUIProvider({ children, showOutlier = false, skin = "signal" }: { children: React.ReactNode; showOutlier?: boolean; skin?: DialogSkin }) {
  return (
    <DialogSkinProvider value={skin}>
      <ToastProvider>
        <ConfirmProvider>
          <CommandPaletteProvider showOutlier={showOutlier}>{children}</CommandPaletteProvider>
        </ConfirmProvider>
      </ToastProvider>
    </DialogSkinProvider>
  );
}
