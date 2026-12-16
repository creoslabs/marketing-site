import { finishedText, isFinished, withoutLeadingSentence } from "./editorial";
import type { Benchmark } from "./report-facts";
import { outputSummary, type OutputSummary } from "./output-summary";
import sharp from "sharp";
import { scoreModel } from "./score-model";
import type { Completeness } from "./completeness";
import { PLATFORM_LABEL, scoringFormat, type Asset, type StaticFinding, type VideoFinding } from "@/app/signal/data";
import type { AssetDetail } from "@/app/signal/live-data";
import { formatClock, ratioLabel } from "@/app/signal/format";
import {
  PROVENANCE_LABEL,
  STRATEGIC_LABEL,
  TECHNICAL_LABEL,
  objectiveLabel,
  reconcileFailure,
  type Assessment,
  type ExecSummary,
} from "@/app/signal/methodology";
import type { ResolvedBrand } from "@/app/signal/report-branding";
import { SPECS_VERIFIED_ON } from "@/app/signal/specs";
import { placementContextOf } from "@/app/signal/placements";
import { overallReadiness } from "./report-facts";
import {
  reportCounts,
  type ReportCounts,
  estimateAfter,
  placementMatrix,
  assetTitle,
  showCtaSuggestions,
  technicalSummary,
  TECH_WORD,
  type MatrixRow,
  type Recommendation,
} from "@/app/signal/presentation";

export type ReportType = "client" | "technical";
export type ReportTheme = "light" | "dark";
export type ReportOptions = { reportType: ReportType; theme: ReportTheme; includeEvidence: boolean };
export type ReportRec = Recommendation & { frame?: ReportFrame };

// What the PDF renders. Built on the server from the stored analysis, never
// from anything the browser sends, so the PDF can only say what the report
// says: the same assessments, the same summary, the same findings.

export type ReportFrame = { t: number; dataUrl: string; flagged: boolean };

export type ReportFindingItem = {
  timestamp: string;
  criterion: string;
  detail: string;
  failure: boolean;
  // Video: the sampled frame nearest this finding. Static: a letter marker.
  frame?: ReportFrame;
  marker?: string;
};

export type ReportPlatformSection = {
  label: string;
  readiness: number;
  assessment: Assessment;
};

export type ReportModel = {
  options: ReportOptions;
  // The same authoritative summary the on-screen and shared reports read: scores, technical status, counts, context.
  summary: OutputSummary;
  // A readable name for the creative; the raw upload name stays in file.name.
  title: string;
  cover: { dataUrl: string; ratio: number } | null;
  recs: ReportRec[];
  // The same counts, in the same words, as the on-screen report.
  counts: ReportCounts;
  resolvedCount: number;
  estimate: { from: number; to: number } | null;
  bars: { label: string; score: number; note: string }[];
  matrix: MatrixRow[];
  techByPlatform: { label: string; summary: string; rows: { name: string; word: string; tone: "good" | "bad" | "neutral"; evidence: string }[] }[];
  showCta: boolean;
  objectiveId: string;
  brand: ResolvedBrand;
  file: {
    name: string;
    kind: "video" | "static" | "carousel";
    // "Video · 1:01 · 1080×1920 · 9:16", assembled from the file's measurements.
    summaryLine: string;
    platforms: string;
    date: string;
    objective: string;
    methodologyVersion: string;
  };
  exec: ExecSummary;
  // How the headline was made from the placements: "Average of 2 placements: ..." from 2.3.0 with several, else null. And how the
  // placements were decided (chosen one by one, or came with the platform before 2.3.0).
  overall: { note: string | null; placementContext: string; chosen: boolean };
  // The creative's measured size, so the publishing page can draw it whole in each placement's frame.
  size: { width: number; height: number } | null;
  platforms: ReportPlatformSection[];
  topFix: { title: string; body: string; timestamps: string[]; benefit: string; priority: string | null; criteria: string[] };
  fixChanges: { target: string; instruction: string }[];
  hookLines: string[];
  ctaLines: string[];
  frames: ReportFrame[];
  hero: { dataUrl: string } | null;
  // A carousel: every slide, in order, for the report to show in sequence.
  slides: { position: number; dataUrl: string }[];
  findings: ReportFindingItem[];
  staticRegions: { marker: string; top: number; left: number; width: number; height: number; failure: boolean }[];
  notes: string | null;
  // Only when there are enough other assets for a comparison to mean something.
  comparison: { median: number; percentile: number | null; peers: number; benchmark?: Benchmark | null } | null;
  sources: { label: string; url: string }[];
  specsVerifiedOn: string;
  // The same completeness, score components and experiments as the on-screen report (lib/signal/completeness.ts, score-model.ts).
  completeness: Completeness | null;
  components: { key: string; label: string; score: number | null; weight: number }[];
  testIdeas: string[];
};

// A thumbnail small enough that twelve of them don't bloat the PDF.
async function thumbDataUrl(url: string, width: number): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const input = Buffer.from(await res.arrayBuffer());
    const out = await sharp(input).resize({ width, withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer();
    return `data:image/jpeg;base64,${out.toString("base64")}`;
  } catch {
    return null;
  }
}

export function summaryLineOf(asset: Asset): string {
  const parts: string[] = [asset.format === "video" ? "Video" : asset.format === "carousel" ? "Carousel" : "Static"];
  if (asset.format === "carousel" && asset.slideCount) parts.push(`${asset.slideCount} slides`);
  if (asset.format === "video" && asset.durationSeconds) parts.push(formatClock(asset.durationSeconds));
  if (asset.width && asset.height) {
    parts.push(`${asset.width}×${asset.height}`);
    parts.push(ratioLabel(asset.width, asset.height));
  }
  return parts.join(" · ");
}

export async function buildReportModel(args: {
  detail: AssetDetail;
  brand: ResolvedBrand;
  notes: string | null;
  comparison: ReportModel["comparison"];
  options: ReportOptions;
}): Promise<ReportModel> {
  const { detail, brand, notes, comparison, options } = args;
  const { asset, assessments, exec } = detail;
  // A client report is only made for an analysis that carries a readiness score (the export route refuses the others first).
  const score = asset.score;
  if (score === null) throw new Error("ANALYSIS_UNSCORED");
  // Every paragraph a client reads finishes: a summary stored cut mid-sentence keeps its finished sentences (lib/signal/editorial.ts).
  // Nothing is added to it. The readiness heading sits directly above and the next steps directly below, so "<tier>." or "The first
  // change to make: …" would say one of them twice (audit 2026-12-16). With no finished sentence left there is no summary paragraph.
  const kept = isFinished(exec.assessment) ? exec.assessment.trim() : (finishedText(exec.assessment) ?? "");
  const assessmentText = withoutLeadingSentence(kept, exec.tier);
  const isVideo = asset.format === "video";
  const primary = assessments[0];

  // Findings must agree with the results they cite (see reconcileFailure).
  const failureOf = (criterion: string, flagged: boolean) => reconcileFailure(criterion, flagged, primary);

  let frames: ReportFrame[] = [];
  let findings: ReportFindingItem[] = [];
  let hero: ReportModel["hero"] = null;
  let staticRegions: ReportModel["staticRegions"] = [];
  let slides: ReportModel["slides"] = [];

  if (asset.format === "carousel") {
    // Each slide is its own picture; a finding names its slide, so no region is drawn over a picture it is not about.
    const cf = detail.findings as StaticFinding[];
    const loaded = await Promise.all((detail.slides ?? []).map(async (s) => ({ position: s.position, dataUrl: s.url ? await thumbDataUrl(s.url, 420) : null })));
    slides = loaded.filter((s): s is { position: number; dataUrl: string } => s.dataUrl !== null);
    findings = cf.map((f) => ({
      timestamp: f.slide ? `Slide ${f.slide}` : "Sequence",
      criterion: f.criterion,
      detail: f.body,
      failure: f.marker === "B",
    }));
  } else if (isVideo) {
    const vf = detail.findings as VideoFinding[];
    const flaggedAt = (t: number) => vf.some((f) => failureOf(f.criterion, f.failure) && Math.abs(f.t - t) <= 1);
    const loaded = await Promise.all(
      (detail.frames ?? []).map(async (f) => {
        const dataUrl = await thumbDataUrl(f.url, 300);
        return dataUrl ? { t: f.t, dataUrl, flagged: flaggedAt(f.t) } : null;
      })
    );
    frames = loaded.filter((f): f is ReportFrame => f !== null);
    const nearest = (t: number) => (frames.length === 0 ? undefined : frames.reduce((c, f) => (Math.abs(f.t - t) < Math.abs(c.t - t) ? f : c)));
    findings = vf.map((f) => ({
      timestamp: formatClock(f.t),
      criterion: f.criterion,
      detail: f.body,
      failure: failureOf(f.criterion, f.failure),
      frame: nearest(f.t),
    }));
  } else {
    const sf = detail.findings as StaticFinding[];
    if (detail.assetUrl) {
      const dataUrl = await thumbDataUrl(detail.assetUrl, 760);
      if (dataUrl) hero = { dataUrl };
    }
    findings = sf.map((f) => ({
      timestamp: f.marker === "check" ? "✓" : f.marker,
      criterion: f.criterion,
      detail: f.body,
      failure: f.marker === "B",
      marker: f.marker === "check" ? "✓" : f.marker,
    }));
    staticRegions = sf.map((f) => ({
      marker: f.marker === "check" ? "✓" : f.marker,
      top: f.region.top,
      left: f.region.left,
      width: f.region.width,
      height: f.region.height,
      failure: f.marker === "B",
    }));
  }

  // The revision brief. Resolved and dismissed items drop out of the client
  // report; the count says how many were done.
  const status = detail.recStatus;
  // Brand's report carries the highest-impact recommendation; the detailed brief is Agency.
  const allRecs = detail.recommendations;
  const isOpen = (r: Recommendation) => (status[r.id] ?? "outstanding") === "outstanding" || status[r.id] === "in_progress";
  const openRecs = allRecs.filter(isOpen);
  const recs: ReportRec[] = openRecs.map((r) => ({ ...r, frame: r.frameT === null ? undefined : frames.find((f) => f.t === r.frameT) }));
  const est = estimateAfter(primary, openRecs, exec.readiness);

  // 3.0.0: the PDF names the same components as the report: creative readiness's two parts, then each placement's own readiness, so
  // a placement that differs is never hidden in the average.
  const v3 = detail.v3?.assessment ?? null;
  const bars = v3
    ? [
        ...(v3.platformScore !== null ? [{ label: "Platform suitability", score: v3.platformScore, note: v3.placements.length > 1 ? `Average of ${v3.placements.length} placements` : "40% of readiness" }] : []),
        ...(v3.strategyScore !== null ? [{ label: "Creative strategy", score: v3.strategyScore, note: "60% of readiness" }] : []),
        // Every placement that counts towards the readiness, however many were chosen.
        ...v3.placements.filter((pl) => pl.readiness !== null).map((pl) => ({ label: PLATFORM_LABEL[pl.placement], score: pl.readiness as number, note: pl.technicalStatus === "not_ready" ? "Not technically ready" : pl.technicalStatus === "ready" ? "Technically ready" : "Not verified" })),
      ]
    : isVideo && detail.beats.length > 0
      ? detail.beats.map((b) => ({ label: b.name, score: b.score, note: formatClock(b.start) }))
      : // The same categories, over the same placements as the headline, as the report and Compare (lib/signal/score-model.ts).
        scoreModel({ score: exec.readiness, methodologyVersion: detail.asset.methodologyVersion ?? primary.methodologyVersion, assessments }).categories.filter((c) => c.score != null).map((c) => ({ label: c.label, score: c.score as number, note: c.scope === "placements" ? `Average of ${c.byPlacement.length} placements` : "This placement" }));

  const techByPlatform = assessments.map((a) => ({
    label: PLATFORM_LABEL[a.platform],
    summary: technicalSummary(a).text,
    rows: a.technical.map((t) => ({
      name: t.name,
      word: TECH_WORD[t.status],
      tone: t.status === "pass" ? ("good" as const) : t.status === "fail" ? ("bad" as const) : ("neutral" as const),
      evidence: t.evidence,
    })),
  }));

  // Every official page a technical result was checked against.
  const seen = new Map<string, string>();
  for (const a of assessments) for (const t of a.technical) for (const r of t.references) seen.set(r.url, r.label);

  const coverFrame = frames[0];
  const cover = slides[0]
    ? { dataUrl: slides[0].dataUrl, ratio: asset.width && asset.height ? asset.width / asset.height : 1 }
    : isVideo
    ? coverFrame
      ? { dataUrl: coverFrame.dataUrl, ratio: asset.width && asset.height ? asset.width / asset.height : 9 / 16 }
      : null
    : hero
      ? { dataUrl: hero.dataUrl, ratio: asset.width && asset.height ? asset.width / asset.height : 4 / 5 }
      : null;

  return {
    options,
    summary: outputSummary({ storedScore: score, assessments, recommendations: detail.recommendations, creativeContext: detail.creativeContext, objective: asset.objective ? objectiveLabel(asset.objective) : null, testIdeas: detail.testIdeas }),
    title: assetTitle(asset),
    cover,
    recs,
    counts: reportCounts(primary, allRecs, status),
    resolvedCount: allRecs.length - openRecs.length,
    estimate: est ? { from: exec.readiness, to: est.estimate } : null,
    bars,
    matrix: assessments.length > 1 && detail.access.crossPlacementComparison ? placementMatrix(assessments, (p) => PLATFORM_LABEL[p]) : [],
    techByPlatform,
    showCta: showCtaSuggestions(asset.objective),
    objectiveId: asset.objective ?? "general",
    brand,
    file: {
      name: asset.filename,
      kind: scoringFormat(asset.format),
      summaryLine: summaryLineOf(asset),
      platforms: asset.platforms.map((p) => PLATFORM_LABEL[p]).join(" + "),
      date: asset.postedAt,
      objective: objectiveLabel(asset.objective),
      methodologyVersion: detail.methodologyVersion,
    },
    exec: { ...exec, assessment: assessmentText },
    overall: (() => {
      const ctx = placementContextOf(detail.placementInfo?.record ?? null, asset.platforms);
      return { note: overallReadiness(assessments, score, detail.placementInfo?.overallBasis).note, placementContext: ctx.text, chosen: ctx.chosen };
    })(),
    size: asset.width && asset.height ? { width: asset.width, height: asset.height } : null,
    platforms: assessments.map((a) => ({ label: PLATFORM_LABEL[a.platform], readiness: a.readiness, assessment: a })),
    topFix: {
      title: detail.topFix.title,
      body: detail.topFix.body,
      timestamps: (detail.topFix.timestamps ?? []).map((t) => formatClock(t)),
      benefit: detail.topFix.benefit ?? "",
      priority: detail.topFix.priority ?? null,
      criteria: detail.topFix.criteria,
    },
    fixChanges: detail.fixPlan?.changes ?? [],
    hookLines: detail.fixPlan?.hookLines ?? [],
    ctaLines: detail.fixPlan?.ctaLines ?? [],
    frames,
    hero,
    slides,
    findings,
    staticRegions,
    notes,
    // A benchmark only for a complete assessment: a limited one is not ranked against others.
    comparison: detail.completeness && detail.completeness.state !== "complete" ? null : comparison,
    sources: [...seen].map(([url, label]) => ({ url, label })),
    specsVerifiedOn: SPECS_VERIFIED_ON,
    completeness: detail.completeness ?? null,
    components: scoreModel({ score: exec.readiness, methodologyVersion: detail.asset.methodologyVersion ?? primary.methodologyVersion, assessments, v3: detail.v3?.assessment ?? null }).components.map((c) => ({ key: c.key, label: c.label, score: c.score, weight: c.weight })),
    testIdeas: detail.testIdeas,
  };
}

export { PROVENANCE_LABEL, STRATEGIC_LABEL, TECHNICAL_LABEL };
