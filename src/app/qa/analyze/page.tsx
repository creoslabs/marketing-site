import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain } from "@/components/app/ui";
import { AnalyzeDropzone } from "@/app/signal/analyze/analyze-dropzone";
import { AnalyzeHeader } from "@/app/signal/analyze/analyze-header";
import a from "@/app/signal/analyze/analyze.module.css";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "Analyse fixture", robots: { index: false, follow: false } };

// The Analyse page on synthetic data, inside the real shell, with no session or database. Choosing a file does not upload or analyse
// anything here (no storage, no key). Development only: 404 in production.
export default function AnalyzeFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <SignalFrame>
      <AppMain>
        <div className={a.page} data-appbar="inset">
          <AnalyzeHeader />
          <AnalyzeDropzone workspaceId="fixture-org" remaining={958} defaultClientId="c1" />
        </div>
      </AppMain>
    </SignalFrame>
  );
}
