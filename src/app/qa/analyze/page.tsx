import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain, PageHeader } from "@/components/app/ui";
import { UsageMeter } from "@/components/app/usage-meter";
import { AnalyzeDropzone } from "@/app/signal/analyze/analyze-dropzone";
import { SignalFrame } from "../signal-frame";
import { FIXTURE_ALLOWANCE, FIXTURE_CAMPAIGNS, FIXTURE_CLIENTS } from "../signal-fixture";

export const metadata: Metadata = { title: "Analyse fixture", robots: { index: false, follow: false } };

// The Analyse page on synthetic data, inside the real shell, with no session or database. Choosing a file does not upload or analyse
// anything here (no storage, no key). Development only: 404 in production.
export default function AnalyzeFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <SignalFrame>
      <AppMain>
        <div style={{ maxWidth: 1180, width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: 22 }}>
          <PageHeader
            actions={<div style={{ width: 260 }}><UsageMeter allowance={FIXTURE_ALLOWANCE} compact /></div>}
            line1="Analyse creative"
            sub="Fixture Agency · Client A · The format is detected from the file, and each placement is assessed against its own requirements."
          />
          <AnalyzeDropzone workspaceReady workspaceId="fixture-org" remaining={FIXTURE_ALLOWANCE.remaining} clients={FIXTURE_CLIENTS} campaigns={FIXTURE_CAMPAIGNS} canCreateClients defaultClientId="c1" />
        </div>
      </AppMain>
    </SignalFrame>
  );
}
