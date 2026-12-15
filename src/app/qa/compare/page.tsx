import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { assess, METHODOLOGY_VERSION, overallReadinessOf } from "@/app/signal/methodology";
import type { Asset, Criterion, Platform } from "@/app/signal/data";
import { scoreModel } from "@/lib/signal/score-model";
import { assetTitle } from "@/app/signal/presentation";
import { CompareScreen, type CompareSideView } from "@/app/signal/compare/compare-screen";
import { compare, compareSummary, type Side } from "@/lib/signal/compare";
import { fixtureCriteria, fixtureFrames, videoFixture } from "../report/fixture";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "Compare fixture", robots: { index: false, follow: false } };

// Compare on synthetic data, inside the real shell, with no session or database:
// /qa/compare?mode=revision|two|incompatible|incomplete|empty|missing. Development only: 404 in production.
const FIXED = new Set(["Hook window text on screen", "Text legibility & hold time"]);

// Two placements, so the comparison shows its averaged scope (Readiness, and each placement-specific row, over the same placements).
const PLACEMENTS: Platform[] = ["YouTube In-Stream", "Facebook & Instagram Feed"];
function side(id: string, name: string, criteria: Criterion[], opts: { version?: string; revisionOf?: string | null } = {}): { side: Side; view: CompareSideView } {
  const base = videoFixture().asset;
  const version = opts.version ?? METHODOLOGY_VERSION;
  const assessments = PLACEMENTS.map((platform) => assess({ platform, format: "video", objective: "general", criteria, width: 1920, height: 1080, durationSeconds: 60, audio: "detected", methodologyVersion: version }));
  const score = overallReadinessOf(assessments.map((a) => ({ readiness: a.readiness, strategicScore: a.strategicScore, technicalScore: a.technicalPassRate })), version).readiness;
  const asset: Asset = { ...base, id, filename: `${name}.mp4`, displayName: name, platforms: PLACEMENTS, score, criteria, assetUrl: fixtureFrames[2].url };
  const s: Side = { id, title: assetTitle(asset), format: "video", score, methodologyVersion: version, objective: "general", platforms: PLACEMENTS, createdAtIso: asset.createdAtIso, revisionOf: opts.revisionOf ?? null, assessments, model: scoreModel({ score, methodologyVersion: version, assessments }) };
  return { side: s, view: { id, role: "", title: s.title, lib: asset, ratio: 16 / 9, meta: `16:9 · Video · General best practices · YouTube In-Stream + Meta Feed · Assessed Dec 6 · Scoring method v${s.methodologyVersion}`, score: s.score, displayName: name, filename: asset.filename } };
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
  const B0 = side("fx-b", revision ? "Solace · Spring serum 15s v2" : "Fall capsule · Hero 15s · Final master export for paid social (approved cut, v12)", improved, { revisionOf: revision ? "fx-a" : null, version: mode === "incompatible" ? "2.0.0" : undefined });
  // An analysis that could not be scored: the data layer gives it no readiness score (lib/signal/completeness.ts).
  const B = mode === "incomplete" ? { side: { ...B0.side, score: null, scored: false }, view: { ...B0.view, score: null } } : B0;
  const cmp = compare(A.side, B.side);
  const sides = [cmp.a, cmp.b].map((x, i) => ({ ...(x.id === "fx-a" ? A.view : B.view), role: revision ? (i === 0 ? "Original" : "Revision") : `Creative ${i + 1}` })) as unknown as [CompareSideView, CompareSideView];
  const summary = compareSummary(cmp);
  return (
    <SignalFrame>
      <CompareScreen
        state="ready"
        workspaceName="Solace Skincare"
        cmp={cmp}
        sides={sides}
        options={[
          { id: "fx-a", filename: A.side.title, score: A.side.score },
          { id: "fx-b", filename: B.side.title, score: B.side.score },
          { id: "fx-c", filename: "Fall capsule · Cutdown 6s", score: 71 },
        ]}
        summary={summary}
        csv={cmp.compatible ? [["Check", A.side.title, B.side.title]] : null}
        canEdit
      />
    </SignalFrame>
  );
}
