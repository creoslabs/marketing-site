"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const viewerZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const noZone = () => null;

// The viewer's time zone ("Australia/Sydney"), or null on the server and during hydration, so the server's HTML and the browser's first
// render match; React re-renders with the zone straight after hydrating (dates.ts, rule 2). Kept apart from dates.ts so a Server Component
// can import the formatting without pulling a hook into its graph.
export function useViewerZone(): string | null {
  return useSyncExternalStore(subscribe, viewerZone, noZone);
}
