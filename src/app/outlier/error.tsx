"use client";

import { SignalRouteError } from "@/components/signal/states";

// Catches anything a page in this section throws, inside the section's layout so the sidebar stays and the person can retry or move on.
export default function SectionError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <SignalRouteError error={error} retry={retry} homeHref="/outlier" homeLabel="Back to Outlier" />;
}
