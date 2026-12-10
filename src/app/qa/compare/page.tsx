import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { assess, METHODOLOGY_VERSION } from "@/app/signal/methodology";
import type { Asset, Criterion } from "@/app/signal/data";
import { assetTitle } from "@/app/signal/presentation";
import { CompareScreen, type CompareSideView } from "@/app/signal/compare/compare-screen";
import { compare, type Side } from "@/lib/signal/compare";
import { fixtureCriteria, fixtureFrames, videoFixture } from "../report/fixture";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "Compare fixture", robots: { index: false, follow: false } };

// Compare on synthetic data, inside the real shell, with no session or database:
// /qa/compare?mode=revision|two|incompatible|cross|empty|missing. Development only: 404 in production.
const FIXED = new Set(["Hook window text on screen", "Text legibility & hold time"]);

function side(id: string, name: string, criteria: Criterion[], opts: { version?: string; revisionOf?: string | null } = {}): { side: Side; view: CompareSideView } {
  const base = videoFixture().asset;
  const assessment = assess({ platform: "YouTube In-Stream", format: "video", objective: "general", criteria, width: 1920, height: 1080, durationSeconds: 60, audio: "detected", methodologyVersion: opts.version ?? METHODOLOGY_VERSION });
  const asset: Asset = { ...base, id, filename: `${name}.mp4`, displayName: name, platforms: ["YouTube In-Stream"], score: assessment.readiness, criteria, assetUrl: fixtureFrames[2].url };
  const s: Side = { id, title: assetTitle(asset), format: "video", score: assessment.readiness, methodologyVersion: opts.version ?? METHODOLOGY_VERSION, objective: "general", platforms: ["YouTube In-Stream"], createdAtIso: asset.createdAtIso, revisionOf: opts.revisionOf ?? null, assessment };
  return { side: s, view: { id, role: "", title: s.title, lib: asset, ratio: 16 / 9, meta: `16:9 · Video · General best practices · YouTube In-Stream · Assessed Dec 6 · Scoring method v${s.methodologyVersion}`, score: s.score, categories: null, displayName: name, filename: asset.filename } };
}

export default async function CompareFixture({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { mode = "revision" } = await searchParams;
  if (mode === "empty" || mode === "missing") {
    return (
      <SignalFrame>
        <CompareScreen state={mode} />
      </SignalFrame>
    );
  }
  const improved = fixtureCriteria.map((c) => (FIXED.has(c.name) ? { ...c, verdict: "pass" as const, evidence: "Fixed in the revision." } : c));
  const revision = mode === "revision";
  const A = side("fx-a", "Solace · Spring serum 15s", fixtureCriteria);
  const B = side("fx-b", revision ? "Solace · Spring serum 15s v2" : "Fall capsule · Hero 15s", improved, { revisionOf: revision ? "fx-a" : null, version: mode === "incompatible" ? "2.0.0" : undefined });
  const cmp = compare(A.side, B.side);
  const sides = [cmp.a, cmp.b].map((x, i) => ({ ...(x.id === "fx-a" ? A.view : B.view), role: revision ? (i === 0 ? "Original" : "Revision") : `Creative ${i + 1}`, categories: cmp.categories ? cmp.categories.map((c) => ({ label: c.label, value: i === 0 ? c.a : c.b })) : null })) as [CompareSideView, CompareSideView];
  const summary = !cmp.compatible ? null : revision ? `The revision scores ${Math.abs(cmp.delta!)} points ${cmp.delta! > 0 ? "higher" : "lower"} than the original.` : `${cmp.leader === cmp.b.id ? cmp.b.title : cmp.a.title} scores ${Math.abs(cmp.delta!)} points higher than ${cmp.leader === cmp.b.id ? cmp.a.title : cmp.b.title}.`;
  return (
    <SignalFrame>
      <CompareScreen
        state="ready"
        cmp={cmp}
        sides={sides}
        options={[
          { id: "fx-a", filename: A.side.title, score: A.side.score },
          { id: "fx-b", filename: B.side.title, score: B.side.score },
          { id: "fx-c", filename: "Fall capsule · Cutdown 6s", score: 71 },
        ]}
        crossClient={mode === "cross" ? { a: "Solace Skincare", b: "Fall Capsule" } : null}
        summary={summary}
        csv={[["Check", A.side.title, B.side.title]]}
        canEdit
      />
    </SignalFrame>
  );
}
