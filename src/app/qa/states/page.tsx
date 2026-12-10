import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SignalLoading, SignalNotFound, type LoadingShape } from "@/components/signal/states";
import { ErrorFixture } from "./error-fixture";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "States fixture", robots: { index: false, follow: false } };

const SHAPES: LoadingShape[] = ["cards", "table", "detail", "form", "overview", "compare"];

// Route-level states inside the real shell: /qa/states?view=error|notfound|loading-cards|loading-table|loading-detail|loading-form|loading-overview|loading-compare.
// Development only: 404 in production.
export default async function StatesFixture({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { view = "error" } = await searchParams;
  const shape = SHAPES.find((s) => view === `loading-${s}`);
  return (
    <SignalFrame>
      {view === "notfound" ? (
        <SignalNotFound homeHref="/qa/library" homeLabel="Back to the library" />
      ) : shape ? (
        <SignalLoading shape={shape} />
      ) : (
        <ErrorFixture />
      )}
    </SignalFrame>
  );
}
