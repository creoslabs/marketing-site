"use client";

import { SignalRouteError } from "@/components/signal/states";

// Catches anything a page in this section throws, inside the section's layout
// so the header stays and the person can retry or move on.
export default function SectionError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <SignalRouteError error={error} retry={retry} homeHref="/workspace" homeLabel="Back to Workspace" />;
}
