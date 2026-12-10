"use client";

import { createContext, useContext } from "react";

// Which look the shared dialogs, toasts and confirms wear. Signal and the workspace pages use "signal"; Outlier keeps "legacy" until it is
// redesigned. Set once by WsUIProvider.
export type DialogSkin = "signal" | "legacy";

const DialogSkinContext = createContext<DialogSkin>("signal");

export const DialogSkinProvider = DialogSkinContext.Provider;

export function useDialogSkin(): DialogSkin {
  return useContext(DialogSkinContext);
}
