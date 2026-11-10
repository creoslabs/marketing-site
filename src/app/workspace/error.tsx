"use client";

import { RouteError } from "@/components/app/route-error";

// Catches anything a page in this section throws, inside the section's layout
// so the header stays and the person can retry or move on.
export default function SectionError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <RouteError error={error} retry={retry} homeHref="/workspace" homeLabel="Back to Workspace" />;
}
