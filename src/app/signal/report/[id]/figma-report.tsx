"use client";

import type { V3Detail } from "@/lib/signal/v3/view";
import NextImage from "next/image";
import { UPLOAD_ACCEPT } from "@/lib/signal/upload-types";
import Link from "next/link";
import { Fragment, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ws-toast";
import { AppMain } from "@/components/app/ui";
import { placementState } from "@/lib/signal/placement-state";
import { consolidateFindings, headlineCounts, overallReadiness, overviewSummary, placementListState, placementStatus, readyCount as readyOf, subScores, type Benchmark, type PlacementTone } from "@/lib/signal/report-facts";
import { placementContextOf, type PlacementRecord } from "../../placements";
import { analyzeOne } from "../../analyze/analyze-dropzone";
import { PLATFORM_LABEL, SAFE_ZONE_THRESHOLDS, type Asset, type CarouselSlideView, type MomentumPoint, type Platform, type StaticFinding, type VideoFinding } from "../../data";
import { SlideViewer } from "@/components/signal/slide-viewer";
import { SlideSafeZone } from "@/components/signal/slide-safe-zone";
import { formatClock } from "../../format";
import { objectiveLabel, STRATEGIC_LABEL, TECHNICAL_LABEL, type Assessment, type ExecSummary } from "../../methodology";
import { displayName } from "../../labels";
import { assetTitle, recCountText, recCounts, timestampLabel, type Recommendation } from "../../presentation";
import { FollowSystemTheme } from "@/components/app/follow-system-theme";
import { AccentTitle } from "@/components/signal/accent-title";
import { BAND_COLOUR } from "../../band-colour";
import { aspectOf, bandOf, ratioLabel } from "../../dashboard/overview-helpers";
import { PlatformTile } from "../../dashboard/platform-tile";
import { PlacementPreview } from "@/components/signal/placement-preview";
import { ExportPdfButton, type PdfOptions } from "./report-pdf";
import { ShareButton } from "./share-button";
import type { ShareState } from "@/lib/signal/shares";
import type { ReviewStatus } from "@/lib/signal/review";
import type { CreativeLabels } from "@/lib/signal/label-edits";
import { LabelsCard } from "./report-labels";
import { FrameViewer, nearestFrameIndex } from "@/components/signal/frame-viewer";
import { guideForPlatform, isVerticalRatio, SAFE_ZONE_GUIDES, type GuideId } from "@/app/signal/safe-zone-guides";
import { REC_TIER_LABEL } from "@/lib/signal/rec-refine";
import { scoreModel } from "@/lib/signal/score-model";
import { bandWord } from "@/lib/signal/compare";
import { ScoreExplainer } from "./score-explainer";
import type { Completeness } from "@/lib/signal/completeness";
import r from "./figma-report.module.css";
import { framesWereRead, type Availability } from "@/lib/signal/completeness";

// The report as drawn in the Signal Design File: a header, four tabs (Overview, Creative, Technical, Platform), and in each a hero above a
// list of findings with a column of context beside it. Every number and sentence in the findings comes from the saved assessment and its
// recommendations; the headings and the explanatory lines that frame a tab are the file's own wording.

export type ReportTab = "overview" | "creative" | "technical" | "platform";
type Tab = ReportTab;
const ICON = "/brand/signal/report";

export type FigmaReportProps = {
  // Methodology 3.0.0's canonical assessment, when the analysis was made under it (v3/view.ts). The rest of the props are projected from it.
  v3?: V3Detail | null;
  // Whether the analysis carries a score (lib/signal/completeness.ts). Absent: read as complete (fixtures made before it).
  completeness?: Completeness | null;
  availability?: Availability | null;
  asset: Asset;
  assessments: Assessment[];
  exec: ExecSummary;
  recommendations: Recommendation[];
  recStatus: Record<string, string>;
  frames?: { t: number; url: string }[];
  durationSeconds?: number | null;
  momentum?: MomentumPoint[];
  findings?: VideoFinding[];
  // A carousel: its slides in order, and the findings that name a slide.
  slides?: CarouselSlideView[];
  slideFindings?: StaticFinding[];
  // Where the creative stands among comparable analyses in this workspace (report-facts.ts benchmarkOf), or null when not shown.
  benchmark: Benchmark | null;
  testIdeas: string[];
  assetUrl?: string | null;
  pdf?: PdfOptions;
  canShare?: boolean;
  share?: ShareState | null;
  canEdit?: boolean;
  // Whether a person has marked this analysis complete. Absent where it cannot be read (the fixture, before migration 0032).
  analysisStatus?: ReviewStatus;
  clientName?: string | null;
  // How the placements were chosen and how the headline was made from them (live-data placementInfo). Absent: read as before 2.3.0.
  placementInfo?: { record: PlacementRecord | null; overallBasis: "average" | "primary" };
  // How the creative is described (review-server getCreativeLabels): format, messaging angle and the rest, inferred or set by the team,
  // who can change them from Signal's list. Absent or null: not shown (the shared page, or the labels could not be read).
  labels?: CreativeLabels | null;
  // The client-facing page (/share/signal/[token]): read-only, branded by the workspace's report settings, no app navigation, no
  // sharing, export or editing, and no comparison with the workspace's other work. White-label shows no Signal or Creos Labs text.
  shared?: SharedBranding;
};

export type SharedBranding = {
  agencyName: string;
  logoUrl: string | null;
  preparedBy: string | null;
  footer: string | null;
  contact: string | null;
  // #rrggbb replacing the accent, or null for Signal's own.
  accent: string | null;
  initialTab: ReportTab;
  // The viewer's saved theme (cookie), read on the server; absent means they never chose, so the page follows their system.
  theme?: "dark" | "light";
};

// Black or near-white text, whichever reads on the accent.
function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  const l = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return l > 0.4 ? "#101112" : "#ffffff"; // sg-literal: black or white text on a custom accent
}

const IMPACT: Record<Recommendation["priority"], string> = { high: "High impact", medium: "Medium impact", low: "Low impact" };
const ORDER: Record<Recommendation["priority"], number> = { high: 0, medium: 1, low: 2 };

function Icon({ name, w, h }: { name: string; w: number; h: number }) {
  return <NextImage src={`${ICON}/${name}.svg`} alt="" width={w} height={h} unoptimized />;
}

function whereOf(rec: Recommendation): string {
  const ts = rec.primaryTimestamps.length ? rec.primaryTimestamps : rec.timestamps;
  if (ts.length) return timestampLabel(ts);
  // Which of the assessed placements it matters for. A finding shared by several is named once for all of them.
  if (rec.placements.length > 2) return `${rec.placements.length} placements`;
  if (rec.placements.length === 2) return rec.placements.map((x) => PLATFORM_LABEL[x]).join(" and ");
  if (rec.placements[0]) return PLATFORM_LABEL[rec.placements[0]];
  return rec.criteria[0] ?? "Full creative";
}

// Strong / Opportunity / Weak: the words a slide check uses, with the pill colour each takes.
const VERDICT_WORD = { pass: { label: "Strong", cls: "verdictGood" }, partial: { label: "Opportunity", cls: "verdictReview" }, fail: { label: "Weak", cls: "verdictRisk" } } as const;

// The slides a recommendation is about: the slides whose findings are about one of its criteria. Empty means the whole sequence.
function slidesOf(rec: Recommendation, findings: StaticFinding[]): number[] {
  const names = new Set([...rec.criteria, ...rec.criteriaRaw].map((n) => n.toLowerCase()));
  return [...new Set(findings.filter((f) => typeof f.slide === "number" && names.has(f.criterion.toLowerCase())).map((f) => f.slide as number))].sort((a, b) => a - b);
}
const slideWhere = (slides: number[]) => (slides.length === 0 ? "Full sequence" : slides.length === 1 ? `Slide ${String(slides[0]).padStart(2, "0")}` : `Slides ${slides.map((n) => String(n).padStart(2, "0")).join(", ")}`);

// A recommendation as an editorial instruction: a short title with its priority and where it applies; opened, the evidence, the edit, the
// moments (each opens the sampled frame), the placements, the scoring check it addresses (or that it is optional) and how Signal
// reconciled it. Native <details>: keyboard and screen-reader operable without script.
function Finding({ index, rec, passed, where, selected, onSeek, onRegion }: { index: number; rec?: Recommendation; passed?: { where: string; title: string; body: string }; where?: string; selected?: boolean; onSeek?: (t: number) => void; onRegion?: (r: NonNullable<Recommendation["region"]>) => void }) {
  if (passed) {
    return (
      <details className={r.finding}>
        <summary className={r.findSummary}>
          <span className={`${r.num} ${r.passedNum}`}>
            <Icon name="check" w={15} h={15} />
          </span>
          <span className={r.findText}>
            <span className={r.meta}>
              <span className={`${r.impact} ${r.impactPassed}`}>Working well</span>
              <span className={r.where2}>{passed.where}</span>
            </span>
            <h3 className={r.findTitle}>{passed.title}</h3>
          </span>
          <span className={r.findTrail}>
            <span className={r.chev} aria-hidden="true" />
          </span>
        </summary>
        <div className={r.findDetail}>
          <p className={r.findBody}>{passed.body}</p>
        </div>
      </details>
    );
  }
  const x = rec!;
  const label = x.optional ? "Optional" : x.tier ? REC_TIER_LABEL[x.tier] : IMPACT[x.priority];
  const times = (x.primaryTimestamps.length ? x.primaryTimestamps : x.timestamps).concat(x.supportingTimestamps.filter((t) => !x.primaryTimestamps.includes(t))).slice(0, 6);
  const evidence = x.summary || x.issue;
  return (
    <details className={r.finding} data-selected={selected ? "true" : undefined}>
      <summary className={r.findSummary}>
        <span className={r.num}>{index}</span>
        <span className={r.findText}>
          <span className={r.meta}>
            <span className={`${r.impact} ${x.optional ? r.impactOptional : ""}`}>{label}</span>
            <span className={r.where2}>{where ?? whereOf(x)}</span>
          </span>
          <h3 className={r.findTitle}>{x.title}</h3>
        </span>
        <span className={r.findTrail}>
          <span className={r.chev} aria-hidden="true" />
        </span>
      </summary>
      <dl className={r.findDetail}>
        {evidence && (
          <div className={r.field}>
            <dt>Evidence</dt>
            <dd>{evidence}</dd>
          </div>
        )}
        {x.edit && x.edit !== evidence && (
          <div className={r.field}>
            <dt>Recommended edit</dt>
            <dd>{x.edit}</dd>
          </div>
        )}
        {times.length > 0 && (
          <div className={r.field}>
            <dt>{times.length === 1 ? "Timestamp" : "Timestamps"}</dt>
            <dd className={r.timeRow}>
              {times.map((t) =>
                onSeek ? (
                  <button key={t} type="button" className={r.timeBtn} onClick={() => onSeek(t)} aria-label={`Show the sampled frame at ${formatClock(t)}`}>
                    {formatClock(t)}
                  </button>
                ) : (
                  <span key={t} className={r.timeBtn}>{formatClock(t)}</span>
                )
              )}
            </dd>
          </div>
        )}
        {x.region && onRegion && (
          <div className={r.field}>
            <dt>Where</dt>
            <dd>
              <button type="button" className={r.timeBtn} onClick={() => onRegion(x.region!)} aria-label={`Show ${x.region.label} on the creative`}>
                Show on the creative
              </button>{" "}
              <span>{x.region.label.charAt(0).toUpperCase() + x.region.label.slice(1)}, as recorded in the analysis.</span>
            </dd>
          </div>
        )}
        {x.placements.length > 0 && (
          <div className={r.field}>
            <dt>Affected placements</dt>
            <dd>{x.placements.map((pl) => PLATFORM_LABEL[pl]).join(", ")}</dd>
          </div>
        )}
        <div className={r.field}>
          <dt>{x.optional ? "Type" : "Scoring check"}</dt>
          <dd>{x.optional ? "Optional refinement. It does not address a scored weakness, so it is not expected to change the score." : x.criteria.join(", ") || "Not tied to a single check"}</dd>
        </div>
        {x.evidenceRefs.length > 0 && x.evidenceRefs.some((e) => e.evidence !== evidence) && (
          <div className={r.field}>
            <dt>What the analysis recorded</dt>
            <dd>
              <ul className={r.v3Evidence}>
                {x.evidenceRefs.filter((e) => e.evidence !== evidence).slice(0, 4).map((e) => <li key={e.evidence}>{e.evidence}</li>)}
              </ul>
            </dd>
          </div>
        )}
        {(x.notes?.length ?? 0) > 0 && (
          <div className={r.field}>
            <dt>Note</dt>
            <dd>
              <ul className={r.v3Evidence}>
                {x.notes!.map((n) => <li key={n}>{n}</li>)}
              </ul>
            </dd>
          </div>
        )}
        {x.review.length > 0 && (
          <div className={r.field}>
            <dt>Check before relying on it</dt>
            <dd>{x.review.join(" ")}</dd>
          </div>
        )}
      </dl>
    </details>
  );
}

// One rule for a placement's state, shared with the PDF and the client page (lib/signal/report-facts.ts).
const STATE_CLASS: Record<PlacementTone, string> = { good: r.stateReady, review: r.stateReview, info: r.stateInfo, risk: r.stateRisk };
function stateOf(a: Assessment): { label: string; cls: string; reason: string } {
  const s = placementStatus(a);
  return { label: s.word, cls: STATE_CLASS[s.tone], reason: s.reason };
}

const upperFirst = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

// 3.0.0: a placement's technical gate in words, beside its readiness (the two are reported apart: a ready score never hides a failure).
function v3TechnicalNote(a: Assessment): string {
  const failed = a.technical.filter((t) => t.status === "fail").length;
  const met = a.technical.filter((t) => t.status === "pass").length;
  const unverified = a.technical.filter((t) => t.status === "unverified").length;
  if (failed > 0) return `${failed} technical requirement${failed === 1 ? "" : "s"} not met`;
  if (met > 0 && unverified > 0) return `technical requirements partly verified (${met} met, ${unverified} unable to verify)`;
  return met > 0 ? `technical requirements met (${met} verified)` : "technical requirements not verified";
}

// 3.0.0: the recommended changes by class, in the order they are listed, with the optional ones beside them. Counted over the list the
// Overview shows (open items), so the line and the list agree; "execution changes", not "refinements", which names the optional ones.
function v3CountsText(recs: Recommendation[]): string {
  const changes = recs.filter((x) => !x.optional);
  const n = (c: string) => changes.filter((x) => x.findingClass === c).length;
  const parts = [[n("mandatory"), "mandatory publishing issue", "mandatory publishing issues"], [n("strategic"), "strategic improvement", "strategic improvements"], [n("execution"), "execution change", "execution changes"]] as const;
  const optional = recCounts(recs).optional;
  const main = parts.filter(([k]) => k > 0).map(([k, one, many]) => `${k} ${k === 1 ? one : many}`).join(" · ");
  return [main || (optional ? "" : "Nothing to change"), optional ? `${optional} optional` : ""].filter(Boolean).join(" · ");
}

export function FigmaReport(p: FigmaReportProps) {
  const router = useRouter();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const shared = p.shared;
  const [tab, setTab] = useState<Tab>(shared?.initialTab ?? "overview");
  const [shareOpen, setShareOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const complete = p.analysisStatus === "analysis_complete";
  // What the team already marked resolved or dismissed stays out of the lists.
  const status: Record<string, string> = shared ? {} : p.recStatus;

  const { asset, assessments, exec } = p;
  const slides = p.slides ?? [];
  const isCarousel = asset.format === "carousel" && slides.length > 0;
  const [slideIdx, setSlideIdx] = useState(0);
  const slide = slides[slideIdx];
  const primary = assessments[0];
  const state = placementState(primary);
  const isVideo = asset.format === "video";
  const duration = p.durationSeconds ?? null;
  const title = assetTitle(asset);
  // The headline: the stored overall readiness. From 2.3.0 with several placements it is their average (and says so); otherwise the
  // first placement's own score, exactly as before.
  const overall = overallReadiness(assessments, exec.readiness, p.placementInfo?.overallBasis);
  const averaged = overall.basis === "average";
  const placementContext = placementContextOf(p.placementInfo?.record ?? null, asset.platforms);
  const band = bandOf(overall.readiness);
  // The same numbers the library and the dashboard show: the scores stored with the analysis, and counts in one set of words.
  const scores = subScores({ strategic: asset.strategicScore, technical: asset.technicalScore }, state);
  const v3 = p.v3?.assessment ?? null;
  const v3Scored = (component: "platform" | "strategy") => {
    const cats = component === "strategy" ? (v3?.strategy ?? []) : (v3?.placements[0]?.platform ?? []);
    return `${cats.filter((k) => k.status === "assessed").length} of ${cats.filter((k) => k.status !== "not_applicable").length} categories scored`;
  };
  const counts = headlineCounts(primary, p.recommendations, status);
  // An analysis that could not be scored shows no number, verdict, gauge or percentile anywhere (lib/signal/completeness.ts).
  const scored = asset.score !== null && p.completeness?.scored !== false;
  const limited = p.completeness?.state === "limited";
  const [retrying, setRetrying] = useState(false);
  const [retryNote, setRetryNote] = useState<string | null>(null);
  async function retryAnalysis() {
    setRetrying(true);
    setRetryNote(null);
    const res = await fetch(`/api/signal/assets/${asset.id}/retry`, { method: "POST" });
    const j = (await res.json().catch(() => null)) as { error?: string; code?: string; scored?: boolean } | null;
    setRetrying(false);
    if (!res.ok) {
      setRetryNote(j?.error ?? "The analysis couldn't be retried.");
      return;
    }
    toast(j?.scored ? "Analysis complete." : "Retried, but it is still incomplete. It hasn't counted towards your analyses.", j?.scored ? "success" : "error");
    router.refresh();
  }
  // The canonical reading of the score (lib/signal/score-model.ts): its explanation, the Creative tab's categories and Compare all use it.
  const model = scoreModel({ score: exec.readiness, methodologyVersion: asset.methodologyVersion ?? primary?.methodologyVersion ?? "1.0.0", assessments, v3, derivedV3: p.v3?.derivedReadiness ?? null });
  // The sampled frames, and which one is shown: recommendations and the timeline choose it from anywhere in the report.
  const frames = p.frames ?? [];
  const [frameIdx, setFrameIdx] = useState(0);
  const [requestedT, setRequestedT] = useState<number | null>(null);
  const [overlay, setOverlay] = useState<GuideId | null>(null);
  const [showAll, setShowAll] = useState(false);
  // A still creative: the recorded region a finding points at, outlined on the preview until another is chosen.
  const [region, setRegion] = useState<NonNullable<Recommendation["region"]> | null>(null);
  const showRegion = (x: NonNullable<Recommendation["region"]>) => {
    setRegion(x);
    if (tab !== "overview" && tab !== "creative") setTab("overview");
    requestAnimationFrame(() => document.getElementById("creative-preview")?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };
  const seek = (t: number) => {
    if (frames.length === 0) return;
    const { index, exact } = nearestFrameIndex(frames, t);
    setFrameIdx(index);
    setRequestedT(exact ? null : t);
    if (tab === "technical" || tab === "platform") setTab("overview");
    requestAnimationFrame(() => document.getElementById("sampled-frames")?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };

  // Already ordered by tier, priority and evidence (lib/signal/rec-refine.ts); an older brief without tiers falls back to priority.
  const open = p.recommendations.filter((x) => !["resolved", "dismissed"].includes(status[x.id] ?? "outstanding")).sort((a, b) => (a.tier && b.tier ? 0 : ORDER[a.priority] - ORDER[b.priority]));
  const technicalRecs = open.filter((x) => x.kind === "technical");
  const creativeRecs = open.filter((x) => x.kind !== "technical");
  // Placement-specific changes: those tied to some placements and not others, or to a placement's own checks (tier 3).
  const platformRecs = open.filter((x) => x.kind !== "technical" && (x.tier === 3 || (x.placements.length > 0 && x.placements.length < assessments.length)));

  async function uploadRevision(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const { assetId } = await analyzeOne(file, asset.id, asset.platforms);
      router.push(`/signal/report/${assetId}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn’t analyse that revision.", "error");
      setUploading(false);
    }
  }

  // The one decision a person makes about a creative: done when they are happy with the score and its trade-offs. The server checks
  // the role and that the creative is in their organisation.
  async function setAnalysisStatus(next: ReviewStatus) {
    setSavingStatus(true);
    const res = await fetch(`/api/signal/assets/${asset.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "status", status: next }) });
    const j = (await res.json().catch(() => null)) as { error?: string } | null;
    setSavingStatus(false);
    if (!res.ok) return toast(j?.error ?? "That didn’t save.", "error");
    toast(next === "analysis_complete" ? "Analysis marked complete." : "Analysis reopened.", "success");
    router.refresh();
  }

  // ----- the moments the timeline names -----
  const peak = (p.momentum ?? []).reduce<MomentumPoint | null>((best, m) => (!best || m.momentum > best.momentum ? m : best), null);
  const weak = (p.findings ?? []).find((f) => f.failure);
  const editRec = creativeRecs.find((x) => x.timestamps.length > 0);
  const frameUrl = frames[Math.min(frameIdx, Math.max(0, frames.length - 1))]?.url ?? slides[0]?.url ?? p.assetUrl ?? asset.assetUrl ?? null;
  const pct = (t: number) => (duration ? `${Math.max(0, Math.min(100, (t / duration) * 100))}%` : "0%");
  const strip = (() => {
    const f = p.frames ?? [];
    if (f.length <= 4) return f;
    return [0, 1, 2, 3].map((i) => f[Math.round((i * (f.length - 1)) / 3)]);
  })();

  const strategicChecks = state.strategic.scored;
  const sevenNote = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const passedTechnical = primary.technical.find((t) => t.status === "pass");

  // The preview takes the asset's own ratio (Figma: Analysis overview, one frame per format): tall assets keep the 250 x 405 box, wider ones are as wide as their ratio allows at that height.
  const ratio = aspectOf(asset);
  // Inside that box the creative is drawn whole, at its own shape, on the dark stage: never cropped or stretched (SIG-021; it was cut to
  // fill the box, losing about 8% of a 9:16 creative, the strip where safe-zone findings sit). The frame takes the picture's measured shape
  // once it has loaded (the stored size can be missing on older analyses), so a recorded region is drawn on the picture itself.
  const [shape, setShape] = useState<{ url: string; r: number } | null>(null);
  const pictureRatio = shape && shape.url === frameUrl ? shape.r : ratio;
  const measurePicture = (img: HTMLImageElement | null) => {
    if (!img || !frameUrl || !img.complete || !img.naturalWidth || !img.naturalHeight) return;
    const next = img.naturalWidth / img.naturalHeight;
    setShape((cur) => (cur && cur.url === frameUrl && Math.abs(cur.r - next) < 1e-6 ? cur : { url: frameUrl, r: next }));
  };
  const frameViewer = isVideo && frames.length > 0 ? (
    <FrameViewer frames={frames} index={Math.min(frameIdx, frames.length - 1)} onIndex={(i) => { setFrameIdx(i); setRequestedT(null); }} requested={requestedT} duration={duration} ratio={ratio} overlay={overlay} onOverlay={setOverlay} caption={title} />
  ) : null;
  const hero = frameViewer ?? (
    <div id="creative-preview" className={r.preview} data-fit={ratio < 0.66 ? "tall" : "native"} style={{ "--r": ratio } as React.CSSProperties}>
      <div className={r.previewImg}>
        <div className={r.previewFrame} style={{ "--fr": pictureRatio } as React.CSSProperties}>
          {frameUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- a signed storage URL or a data URL, not a static asset next/image can optimize
            <img ref={measurePicture} onLoad={(e) => measurePicture(e.currentTarget)} src={frameUrl} alt="" className={r.previewPic} />
          ) : null}
          {region && !isVideo && (
            <span className={r.region} style={{ top: `${region.top}%`, left: `${region.left}%`, width: `${region.width}%`, height: `${region.height}%` }} role="img" aria-label={`Outlined: ${region.label}`} />
          )}
        </div>
      </div>
      {/* A still: no play control is drawn, because nothing here plays. A video with no stored frames says what this image is. */}
      {isVideo && <span className={r.time}>Preview image · {formatClock(duration ?? 0)}</span>}
    </div>
  );

  // A carousel's picture is its slide viewer; the findings and the safe-zone card beside it follow the slide chosen there.
  const viewer = isCarousel ? <SlideViewer slides={slides} index={slideIdx} onIndex={setSlideIdx} caption={title} /> : null;
  // On the shared page the sections sit under the overview, so the preview is not drawn a second time.
  const sectionHero = shared ? null : viewer ?? hero;
  const slideFindings = p.slideFindings ?? [];
  const list = (items: Recommendation[], passed: { where: string; title: string; body: string } | null, kicker: string, heading: string, countText: string, limit?: number, emptyText?: string) => {
    // On the shared page every finding is in the overview list; the sections add only what the overview does not say.
    if (shared && kicker !== "OVERVIEW FINDINGS") return null;
    return (
    <div>
      <div className={r.listHead}>
        <div>
          <p className={r.kicker}>{kicker}</p>
          <h2 className={r.h2}>{heading}</h2>
        </div>
        <p className={r.count}>{countText}</p>
      </div>
      <div className={r.list}>
        {/* An empty list only means "nothing to improve" when the creative was assessed; otherwise it says why there is nothing. */}
        {items.length === 0 && !passed && (
          <p className={r.empty}>{emptyText ?? (scored || kicker === "SECONDARY CHECKS" ? "Nothing to improve here." : "No edits can be recommended here: not enough of the creative could be assessed.")}</p>
        )}
        {(() => {
          // Corrections first; optional refinements and experiments in their own section, never mixed into the priority list.
          const fixes = items.filter((x) => !x.optional);
          const optional = items.filter((x) => x.optional);
          const shownFixes = limit && !showAll ? fixes.slice(0, limit) : fixes;
          const hidden = (limit ? Math.max(0, fixes.length - limit) : 0) + (limit ? optional.length : 0);
          const row = (rec: Recommendation, i: number) => {
            // A carousel's finding says which slides it is about; the one about the slide on screen is outlined.
            const on = isCarousel ? slidesOf(rec, slideFindings) : null;
            return <Finding key={rec.id} index={i + 1} rec={rec} where={on ? slideWhere(on) : undefined} selected={!!on && !!slide && on.includes(slide.position)} onSeek={isVideo && frames.length > 0 ? seek : undefined} onRegion={!isVideo && !isCarousel ? showRegion : undefined} />;
          };
          return (
            <>
              {shownFixes.map(row)}
              {(!limit || showAll) && optional.length > 0 && (
                <>
                  <p className={r.optionalHead}>Optional refinements · not tied to a scored weakness</p>
                  {optional.map((rec, i) => row(rec, fixes.length + i))}
                </>
              )}
              {limit && hidden > 0 && (
                <button type="button" className={r.moreBtn} aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
                  {showAll ? "Show the top 3 only" : [fixes.length > limit ? `${fixes.length - limit} more change${fixes.length - limit === 1 ? "" : "s"}` : null, optional.length ? `${optional.length} optional` : null].filter(Boolean).join(" and ").replace(/^/, "Show ")}
                </button>
              )}
            </>
          );
        })()}
        {passed && <Finding index={0} passed={passed} />}
      </div>
    </div>
  );
  };

  const placementCard = (
    <aside className={`${r.sideCard} ${r.readiness}`} aria-label="Platform readiness">
      <div className={r.sideHead}>
        <p className={r.sideKicker}>PLATFORM READINESS</p>
        <span className={r.sideCount}>
          {scored ? `${readyOf(assessments)} of ${assessments.length} ready` : "Readiness not available"}
        </span>
      </div>
      {assessments.map((a) => {
        const s = stateOf(a);
        return (
          <div key={a.platform} className={r.pl}>
            <PlatformTile platform={a.platform} size={26} />
            <span className={r.plText}>
              <span className={r.plName}>{PLATFORM_LABEL[a.platform]}</span>
              <span className={r.plNote}>
                {!scored ? `Not scored · ${v3TechnicalNote(a)}` : v3 ? `Readiness ${Math.round(a.readiness)} · ${v3TechnicalNote(a)}` : s.reason}
              </span>
            </span>
            <span className={`${r.state} ${scored ? s.cls : r.stateInfo}`}>{scored ? s.label : "Not assessed"}</span>
          </div>
        );
      })}
    </aside>
  );

  // First appearances, with what was seen and what was heard kept apart. Stored separately on newer analyses; older ones have only the
  // earliest of the two, labelled by how it was observed. A moment with neither is left out.
  const SEEN_LABEL: Record<string, string> = { firstHook: "First hook", firstProduct: "Product", firstBrand: "Brand", primaryMessage: "Primary message", valueProposition: "Value proposition", offer: "Offer", cta: "Call to action" };
  const moments = (p.v3?.moments?.length
    ? p.v3.moments.map((m) => ({ key: m.key, label: SEEN_LABEL[m.key] ?? m.label, seenAt: m.seenAt, heardAt: m.heardAt, heardWithin: m.heardWithin ?? null, heardBasis: m.heardBasis ?? ("line" as const) }))
    : (v3?.timeline ?? []).map((m) => ({ key: m.key, label: SEEN_LABEL[m.key] ?? m.label, seenAt: m.basis === "frames" ? m.at : null, heardAt: m.basis === "speech" ? m.at : null, heardWithin: null as { start: number; end: number } | null, heardBasis: "line" as "word" | "line" }))
  ).filter((m) => m.seenAt != null || m.heardAt != null);

  const timelineCard = isVideo && strip.length > 0 && (
    <aside className={`${r.sideCard} ${r.timeline}`} aria-label="Attention timeline">
      <div className={r.sideHead}>
        <p className={r.sideKicker} style={{ letterSpacing: "1.15px" }}>
          ATTENTION TIMELINE
        </p>
        <span className={r.sideCount}>{duration ? `${Math.round(duration)} sec` : ""}</span>
      </div>
      <div className={r.strip}>
        {strip.map((f) => (
          <button key={f.t} type="button" className={r.thumbBtn} onClick={() => seek(f.t)} aria-label={`Show the sampled frame at ${formatClock(f.t)}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a signed storage URL or a data URL */}
            <img src={f.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          </button>
        ))}
        {weak && duration && (
          <span className={r.mark} style={{ left: `calc(${pct(weak.t)} - 7px)` }} aria-label={`Weak moment at ${formatClock(weak.t)}`}>
            !
          </span>
        )}
      </div>
      {duration && (
        <div className={r.axis} aria-hidden="true">
          <span>0:00</span>
          <span>{formatClock(duration / 3)}</span>
          <span>{formatClock((2 * duration) / 3)}</span>
          <span>{formatClock(duration)}</span>
        </div>
      )}
      {peak && (
        <button type="button" className={r.strongest} onClick={() => seek(peak.t)}>
          <b aria-hidden="true">✦</b>
          Strongest visual moment at {formatClock(peak.t)}
        </button>
      )}
      {moments.length > 0 && (
        <ul className={r.v3Timeline} aria-label="When each part of the message first appears">
          {moments.map((m) => (
            <li key={m.key}>
              <span>
                {m.label}
                {/* Seen and heard are separate observations: a spoken mention is never reported as something shown. */}
                <span className={r.v3TimelineBasis}>
                  {m.seenAt != null && (
                    <button type="button" className={r.timeLink} onClick={() => seek(m.seenAt!)}>
                      seen {formatClock(m.seenAt)} (sampled frame)
                    </button>
                  )}
                  {m.seenAt != null && m.heardAt != null && " · "}
                  {/* Never more precise than the evidence: a word's own timing, a short line's start, or the line it falls in. */}
                  {m.heardAt != null && (m.heardWithin ? <span>heard in the line at {formatClock(m.heardWithin.start)}–{formatClock(m.heardWithin.end)} (transcript; exact moment not timed)</span> : <span>heard {formatClock(m.heardAt)} ({m.heardBasis === "word" ? "word timing" : "transcript line"})</span>)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );

  // How the creative is described (report-labels.tsx). Not on the shared page: an internal working label.
  const labelsCard = !shared && p.labels ? <LabelsCard assetId={asset.id} labels={p.labels} canEdit={Boolean(p.canEdit)} /> : null;

  // The slide on screen: the placement's margins over it, and what was judged about it. A carousel's version of the attention timeline.
  const margins = SAFE_ZONE_THRESHOLDS[primary.platform];
  // A vertical slide on Meta's Reels or Stories or on TikTok is drawn with that placement's safe-zone layout.
  const slideGuide = asset.width && asset.height && isVerticalRatio(asset.width / asset.height) ? guideForPlatform(primary.platform) : null;
  const edge = (v: number | null) => (v === null ? "not measured" : `${Math.round(v)}%`);
  const slideCard = isCarousel && slide && (
    <>
      <aside className={`${r.sideCard} ${r.slideSafe}`} aria-label={`Slide ${slide.position} safe zone`}>
        <p className={r.sideKicker}>PLACEMENT PREVIEW</p>
        <h3 className={r.slideTitle}>Slide {String(slide.position).padStart(2, "0")} safe zone</h3>
        <p className={r.slideLede}>Dashed: keep key content inside. Shaded: the interface may cover it.</p>
        <div className={r.slideFrame}>
          <SlideSafeZone url={slide.url} topPct={margins.topPct} bottomPct={margins.bottomPct} guide={slideGuide} alt={`Slide ${slide.position} with the ${PLATFORM_LABEL[primary.platform]} ${slideGuide ? "safe zone" : "margins"} drawn over it`} />
        </div>
        <p className={r.slideNote}>
          {slideGuide ? `Safe zone: ${SAFE_ZONE_GUIDES[slideGuide].short}.` : `Margins: ${margins.topPct}% top, ${margins.bottomPct}% bottom.`} Closest content to the top edge: {edge(slide.topClearancePct)}; to the bottom: {edge(slide.bottomClearancePct)}.
        </p>
      </aside>
      {slide.checks.length > 0 && (
        <aside className={`${r.sideCard} ${r.slideChecks}`} aria-label={`Slide ${slide.position} checks`}>
          <p className={r.sideKicker}>SLIDE {String(slide.position).padStart(2, "0")} CHECKS</p>
          {slide.checks.map((c) => {
            const w = c.verdict ? VERDICT_WORD[c.verdict] : null;
            return (
              <div key={c.name} className={r.slideCheck}>
                <span className={r.slideCheckHead}>
                  <b>{c.name}</b>
                  <span className={`${r.verdict} ${w ? r[w.cls] : r.verdictInfo}`}>{w ? w.label : "Not assessed"}</span>
                </span>
                {c.evidence && <span className={r.slideCheckBody}>{c.evidence}</span>}
              </div>
            );
          })}
        </aside>
      )}
    </>
  );

  // An analysis that could not be scored: what was verified, what is unavailable, and a way to try again. Never a number, a verdict,
  // a gauge or a percentile. Plain words, no engineering detail; neutral wording so a white-label page carries no product name.
  const verifiedChecks = assessments.reduce((t, a) => t + a.technical.filter((x) => x.status === "pass" || x.status === "fail").length, 0);
  // What the analysis had to go on (lib/signal/completeness.ts availabilityOf): the same answer the brief and the PDF use.
  const visualsUnread = p.availability ? !p.availability.frames : !framesWereRead(p.completeness);
  const assessedNow = [
    verifiedChecks > 0 ? `${verifiedChecks} technical requirement${verifiedChecks === 1 ? "" : "s"} checked across ${assessments.length} placement${assessments.length === 1 ? "" : "s"}` : null,
    asset.width && asset.height ? `The file measured: ${asset.width} × ${asset.height}${isVideo && duration ? `, ${Math.round(duration)} seconds` : ""}` : null,
    frames.length > 0 ? (visualsUnread ? `${frames.length} frames sampled and viewable, but not readable for the assessment` : `${frames.length} frames sampled and viewable`) : null,
    p.v3 && p.v3.transcript.length > 0 ? `${p.v3.transcript.length} spoken lines transcribed` : null,
    // With the frames unread, no category counts as assessed: even pacing needs the shots, and the file's length is listed above.
    ...(visualsUnread ? [] : model.categories.filter((c) => c.score != null).slice(0, 4).map((c) => `${c.label} assessed`)),
  ].filter((x): x is string => !!x);
  const unavailable = [...(p.completeness?.reasons ?? []).map((x) => x.text), ...(p.completeness?.missing ?? []).slice(0, 5).map((m) => `${m}: not assessed`)];
  const incompleteCard = (
    <div className={`${r.card} ${r.incomplete}`} role="region" aria-label="Analysis incomplete">
      <p className={r.ovEyebrow}>CREATIVE READINESS</p>
      <h2 className={r.incTitle}>Analysis incomplete</h2>
      <p className={r.ovLine}>The technical properties of this creative were verified, but not enough of its content could be assessed to give a reliable readiness score.</p>
      {/* The action Signal can actually take (completeness.ts recoveryAction), the same one the library names (SIG-029). */}
      {!shared && p.canEdit && asset.recovery !== "reupload" && (
        <div className={r.incActions}>
          <button type="button" className={r.incRetry} onClick={() => void retryAnalysis()} disabled={retrying}>
            {retrying ? "Retrying…" : "Retry analysis"}
          </button>
          <span className={r.ovMuted}>It won’t count towards your analyses unless it can be scored.</span>
        </div>
      )}
      {!shared && p.canEdit && asset.recovery === "reupload" && <p className={r.ovMuted}>Upload the creative again as a revision to score it.</p>}
      {retryNote && (
        <p className={r.ovWarn} role="alert">
          {retryNote}
        </p>
      )}
      <div className={r.ovRule} />
      <div className={r.ovFacts}>
        <div className={r.ovFact}>
          <p className={r.ovLabel}>ASSESSED</p>
          {assessedNow.length === 0 ? <p className={r.ovMuted}>Nothing could be assessed.</p> : (
            <ul className={r.ovList}>
              {assessedNow.map((x) => (
                <li key={x}>
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                    <path d="m3 7.4 2.6 2.6L11 4.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {x}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={r.ovFact}>
          <p className={r.ovLabel}>NOT AVAILABLE</p>
          <ul className={r.incList}>
            {unavailable.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );

  const overview = (
    <>
      <div className={r.hero}>
        {viewer ?? hero}
        {!scored ? incompleteCard : (
        <div className={r.card}>
          <div className={r.ovTop}>
            <div className={r.ovRing} role="img" aria-label={`Readiness ${overall.readiness} out of 100${overall.note ? `. ${overall.note}` : ""}`}>
              <svg viewBox="0 0 128 70.3929" fill="none" aria-hidden="true">
                <path d="M9.60547 63.9936A54.395 54.395 0 0 1 118.395 63.9936" stroke="var(--sg-track)" strokeWidth="11.1989" strokeLinecap="round" />
                <path d="M9.60547 63.9936A54.395 54.395 0 0 1 118.395 63.9936" stroke={BAND_COLOUR[band.tone as keyof typeof BAND_COLOUR]} strokeWidth="11.1989" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.max(0, Math.min(100, overall.readiness))} 100`} />
              </svg>
              <span className={r.ovNum}>{overall.readiness}</span>
              <span className={r.ovOf}>/ 100</span>
            </div>
            <div className={r.ovText}>
              <p className={r.ovEyebrow}>{v3 ? "CREATIVE READINESS" : "OVERALL READINESS"}</p>
              <p className={r.ovBand}>{exec.tier}</p>
              {/* One placement: the counts of its assessment. Several: how the headline was made, since the counts below are the first placement's. */}
              <p className={r.ovLine}>{averaged && overall.note ? `${overall.note}.` : overviewSummary(counts)}</p>
              {p.benchmark && <p className={r.ovMuted}>{p.benchmark.text}</p>}
            </div>
          </div>

          <div className={r.ovRule} />
          {v3 ? (
            <div className={r.ovSubs}>
              {([
                ["Platform suitability", v3.platformScore, averaged ? `Average of ${v3.placements.length} placements` : v3Scored("platform")],
                ["Creative strategy", v3.strategyScore, v3Scored("strategy")],
              ] as const).map(([name, value, note]) => (
                <Fragment key={name}>
            <div className={r.ovSub}>
              <span className={r.ovSubName}>{name}</span>
              <span className={r.ovSubValue}>{value === null ? "—" : Math.round(value)}</span>
              <span className={r.ovBar}>
                <i style={{ width: `${value === null ? 0 : Math.max(0, Math.min(100, value))}%`, background: value === null ? undefined : BAND_COLOUR[bandOf(value).tone as keyof typeof BAND_COLOUR] }} />
              </span>
              <span className={r.ovSubNote}>{note}</span>
            </div>
                </Fragment>
              ))}
            </div>
          ) : (
          <div className={r.ovSubs}>
            <div className={r.ovSub}>
              <span className={r.ovSubName}>Best practice</span>
              <span className={r.ovSubValue}>{Math.round(scores.strategic)}</span>
              <span className={r.ovBar}>
                <i style={{ width: `${Math.max(0, Math.min(100, scores.strategic))}%`, background: BAND_COLOUR[bandOf(scores.strategic).tone as keyof typeof BAND_COLOUR] }} />
              </span>
<span className={r.ovSubNote}>{averaged ? `Average of ${assessments.length} placements` : strategicChecks > 0 ? `${state.strategic.strong} of ${strategicChecks} checks strong` : "No checks scored"}</span>
            </div>
            <div className={r.ovSub}>
              <span className={r.ovSubName}>Technical</span>
              <span className={r.ovSubValue}>{scores.technical === null ? "—" : Math.round(scores.technical)}</span>
              <span className={r.ovBar}>
                <i style={{ width: `${scores.technical === null ? 0 : Math.max(0, Math.min(100, scores.technical))}%`, background: scores.technical === null ? undefined : BAND_COLOUR[bandOf(scores.technical).tone as keyof typeof BAND_COLOUR] }} />
              </span>
<span className={r.ovSubNote}>{averaged ? (scores.technical === null ? "Not verified" : "Average of placements with a verified requirement") : state.technical.failed > 0 ? sevenNote(state.technical.failed, "requirement not met", "requirements not met") : state.technical.verified > 0 ? "All verified requirements met" : "Not verified"}</span>
            </div>
          </div>
          )}
          {scored && <ScoreExplainer model={model} />}
          <div className={r.ovRule} />
          <div className={r.ovFacts}>
            <div className={r.ovFact}>
              <p className={r.ovLabel}>FIX FIRST</p>
              <p className={r.ovFactTitle}>{open[0]?.optional ? "No scored weakness to fix" : (open[0]?.title ?? exec.highestImpact) || "Nothing to fix first"}</p>
              {open[0] && !open[0].optional && (open[0].primaryTimestamps[0] ?? open[0].timestamps[0]) != null && isVideo && frames.length > 0 && (
                <button type="button" className={r.timeLink} onClick={() => seek(open[0].primaryTimestamps[0] ?? open[0].timestamps[0])}>
                  See the frame at {formatClock(open[0].primaryTimestamps[0] ?? open[0].timestamps[0])}
                </button>
              )}
              <p className={r.ovMuted}>
                {v3 ? v3CountsText(open) : `${counts.technicalText ? `${counts.technicalText} · ` : ""}${counts.findingsText}`}
              </p>
            </div>
            <div className={r.ovFact}>
              <p className={r.ovLabel}>WORKING WELL</p>
              {exec.strengths.length === 0 ? (
                <p className={r.ovMuted}>No standout strengths recorded.</p>
              ) : (
                <ul className={r.ovList}>
                  {exec.strengths.slice(0, 3).map((x) => (
                    <li key={x.name}>
                      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                        <path d="m3 7.4 2.6 2.6L11 4.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      {x.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className={r.ovRule} />
          <p className={r.ovMeta}>
            {[objectiveLabel(exec.objective), assessments.map((a) => PLATFORM_LABEL[a.platform]).join(", "), p.frames && p.frames.length > 0 ? `${p.frames.length} frames sampled` : null, asset.postedAt].filter(Boolean).join(" · ")}
          </p>
          {!placementContext.chosen && <p className={r.ovMuted}>{placementContext.text}</p>}
          {limited && p.completeness && (
            <p className={r.ovWarn}>
              Limited assessment: {p.completeness.reasons.map((x) => x.text).join(" ")} The score covers what could be assessed.
            </p>
          )}
          {!limited && exec.provisional && <p className={r.ovWarn}>Provisional score: {exec.evidenceNote ?? "too little could be assessed to rely on it."}</p>}
        </div>
        )}
      </div>
      <div className={r.body}>
        {list(
          open,
          exec.strengths[0] ? { where: "Full creative", title: exec.strengths[0].name, body: exec.strengths[0].detail } : null,
          scored ? "OVERVIEW FINDINGS" : "PARTIAL FINDINGS",
          scored ? "What to change first" : "What could be assessed",
          // "8 recommended changes · 5 optional": the optional ones are counted apart, never inside the recommended number.
          recCountText(recCounts(open)),
          shared ? undefined : 3,
        )}
        <div className={r.side}>
          {placementCard}
          {isCarousel ? slideCard : timelineCard}
          {labelsCard}
        </div>
      </div>
    </>
  );

  // The creative's categories over the headline's scope (score model), each with the checks behind it from the primary assessment.
  const STATUS_WORD: Record<string, string> = { strong: "Strong", opportunity: "Opportunity", weak: "Weak", na: "Not applicable", unverified: "Unable to verify" };
  const creativeCats = model.categories
    .filter((c) => c.component !== "platform" && c.key !== "Platform fit")
    .map((c) => ({
      ...c,
      checks: primary.strategic
        .filter((x) => (v3 ? x.name === c.label : x.category === c.key))
        .filter((x) => x.status !== "na")
        .map((x) => ({ name: v3 ? "Assessment" : displayName(x.name), word: STATUS_WORD[x.status] ?? x.status, evidence: x.evidence })),
    }));
  const creativeComponent = scored ? (model.components.find((c) => c.key === "strategy" || c.key === "best_practice")?.score ?? null) : null;
  const creative = (
    <>
      <div className={r.hero}>
        {sectionHero}
        <div className={r.review}>
          <p className={r.reviewKicker}>CREATIVE REVIEW</p>
          {/* A still or a carousel has no cut, timeline or sound: its review is about hierarchy and message. */}
          <h2 className={r.reviewTitle}>{isVideo ? "How the cut holds attention" : "How the creative communicates"}</h2>
          <p className={r.reviewLede}>{isVideo ? "Review the opening, strongest moment, and the midpoint edit." : "Review visual hierarchy, message clarity and how effectively the creative communicates its offer."}</p>
          <div className={r.scoreBox}>
            {/* The creative component from the score model: a strategy score that could not be assessed reads "Not scored", never 0. */}
            <b>{creativeComponent == null ? "—" : Math.round(creativeComponent)}</b>
            <span>{creativeComponent == null ? "NOT SCORED" : "CREATIVE"}</span>
          </div>
          {isVideo && duration ? (
            <>
              <div className={r.rule} />
              <div className={r.tlHead}>
                <b>ATTENTION TIMELINE</b>
                <span>{Math.round(duration)} sec</span>
              </div>
              <div className={r.bar}>
                {editRec && editRec.timestamps.length > 0 && <span className={r.barRange} style={{ left: pct(Math.min(...editRec.timestamps)), width: `max(8px, calc(${pct(Math.max(...editRec.timestamps))} - ${pct(Math.min(...editRec.timestamps))}))` }} />}
                {peak && <span className={r.barMark} style={{ left: pct(peak.t) }} />}
              </div>
              <div className={r.ticks} aria-hidden="true">
                <span>0:00</span>
                <span>{formatClock(duration / 3)}</span>
                <span>{formatClock((2 * duration) / 3)}</span>
                <span>{formatClock(duration)}</span>
              </div>
              {peak && (
                <div className={r.line}>
                  <span className={`${r.lineChip} ${r.lineGreen}`}>{formatClock(peak.t)}</span>
                  <span className={r.lineText}>Strongest visual moment</span>
                </div>
              )}
              {editRec && (
                <div className={r.line}>
                  <span className={`${r.lineChip} ${r.lineYellow}`}>{timestampLabel(editRec.timestamps)}</span>
                  <span className={r.lineText}>{editRec.title}</span>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
      <div className={r.body}>
        <div>
          <div className={r.listHead}>
            <div>
              <p className={r.kicker}>CREATIVE STRATEGY</p>
              <h2 className={r.h2}>How each part of the creative scored</h2>
            </div>
            {/* An incomplete analysis has no category scores either: what was observed stays readable, with no number or band. */}
            <p className={r.count}>{scored ? `${creativeCats.length} categories scored` : "Not scored: analysis incomplete"}</p>
          </div>
          <div className={r.list}>
            {creativeCats.length === 0 && <p className={r.empty}>No creative category could be scored.</p>}
            {creativeCats.map((c) => (
              <details key={c.key} className={r.finding}>
                <summary className={r.findSummary}>
                  <span className={r.num}>{scored ? (c.score ?? "—") : "—"}</span>
                  <span className={r.findText}>
                    <span className={r.meta}>
                      <span className={r.impact}>{scored ? bandWord(c.score) : "Not scored"}</span>
                      <span className={r.where2}>{c.scope === "creative" ? "Whole creative" : c.byPlacement.length > 1 ? `Average of ${c.byPlacement.length} placements` : "This placement"}{c.weight != null ? ` · ${c.weight}% of ${c.weightBasis === "readiness" ? "readiness" : "best practice"}` : ""}</span>
                    </span>
                    <h3 className={r.findTitle}>{c.label}</h3>
                  </span>
                  <span className={r.findTrail}>
                    <span className={r.chev} aria-hidden="true" />
                  </span>
                </summary>
                <dl className={r.findDetail}>
                  {c.checks.map((ck) => (
                    <div key={ck.name} className={r.field}>
                      <dt>{scored ? `${ck.name} · ${ck.word}` : "What was observed"}</dt>
                      <dd>{ck.evidence || "No evidence recorded."}</dd>
                    </div>
                  ))}
                  {c.byPlacement.length > 1 && (
                    <div className={r.field}>
                      <dt>By placement</dt>
                      <dd>{c.byPlacement.map((b) => `${b.label} ${scored ? (b.score ?? "not scored") : "not scored"}`).join(" · ")}</dd>
                    </div>
                  )}
                </dl>
              </details>
            ))}
            {creativeRecs.length > 0 && (
              <p className={r.empty}>
                {recCountText(recCounts(creativeRecs), "creative change is", "creative changes are")} listed on the Overview, in priority order.{" "}
                <button type="button" className={r.timeLink} onClick={() => setTab("overview")}>
                  Open the Overview
                </button>
              </p>
            )}
          </div>
        </div>
        <div className={r.side}>
          {p.v3 && p.v3.transcript.length > 0 && (
            <aside className={`${r.sideCard} ${r.note2}`} aria-label="Transcript">
              <p className={r.sideKicker}>TRANSCRIPT</p>
              <details>
                <summary className={r.explainSummary}>{p.v3.transcript.length} spoken lines, with their times</summary>
                <ol className={r.transcript}>
                  {p.v3.transcript.map((t) => (
                    <li key={`${t.start}-${t.text}`}>
                      {isVideo && frames.length > 0 ? (
                        <button type="button" className={r.timeBtn} onClick={() => seek(t.start)}>
                          {formatClock(t.start)}
                        </button>
                      ) : (
                        <span className={r.timeBtn}>{formatClock(t.start)}</span>
                      )}
                      <span title={t.heardAs ? `Transcribed as: ${t.heardAs}` : undefined}>{t.text}</span>
                    </li>
                  ))}
                </ol>
              </details>
              <p className={r.noteRule}>Transcribed automatically; it may contain errors.</p>
            </aside>
          )}
          {p.testIdeas.length > 0 && (
            <aside className={`${r.sideCard} ${r.note2}`}>
              <p className={r.sideKicker} style={{ color: "var(--ws-accent-text)" }}>
                CREATIVE EXPERIMENTS
              </p>
              <p className={r.noteTitle}>{p.testIdeas[0]}</p>
              {p.testIdeas.slice(1, 3).map((t) => (
                <p key={t} className={r.noteBody}>{t}</p>
              ))}
              <p className={r.noteRule}>Separate versions to test. Not corrections, and never counted in the score.</p>
            </aside>
          )}
        </div>
      </div>
    </>
  );

  // What each assessed placement most needs looked at: a requirement not met, then how well the creative fits that placement (shape,
  // safe zone, length), then a requirement that could not be checked.
  const FIT = ["Aspect ratio fit", "Safe-zone overlap across full runtime", "Safe-zone overlap", "Duration", "Placement framing and safe zones", "Pacing and duration suitability", "Opening window and timing"];
  const platformNotes = assessments.map((a) => {
    const failed = a.technical.find((t) => t.status === "fail");
    const fit = a.strategic.filter((x) => FIT.includes(x.name) && (x.status === "weak" || x.status === "opportunity")).sort((x, y) => (x.status === y.status ? 0 : x.status === "weak" ? -1 : 1))[0];
    const unverified = a.technical.find((t) => t.status === "unverified");
    const s = stateOf(a);
    const pick = failed ?? fit ?? unverified;
    // What is strongest for this placement, among its own (placement-specific) checks.
    const strength = a.strategic.find((x) => x.tier === 1 && x.status === "strong");
    return { a, s, title: pick ? displayName(pick.name) : "Requirements met", body: pick ? pick.evidence : `${PLATFORM_LABEL[a.platform]} meets the requirements that could be checked.`, weakness: fit ? displayName(fit.name) : null, strength: strength ? displayName(strength.name) : null };
  });

  // The file as measured, beside each placement's requirements. 3.0.x analyses stored the full probe; earlier ones only the size and length.
  const file = p.v3?.file ?? null;
  const mb = (b: number) => `${(b / (1024 * 1024)).toFixed(1)} MB`;
  const specRows: [string, string][] = [
    ["Dimensions", asset.width && asset.height ? `${asset.width} × ${asset.height} (${ratioLabel(asset)}, ${asset.width === asset.height ? "square" : asset.width > asset.height ? "landscape" : "portrait"})` : "Not recorded"],
    ...(isVideo ? ([["Duration", duration ? `${duration.toFixed(1)} s` : "Not recorded"]] as [string, string][]) : []),
    ["File size", file?.sizeBytes ? mb(file.sizeBytes) : "Not recorded for this analysis"],
    ["Container", file?.container ? file.container.split(",")[0].toUpperCase() : "Not recorded for this analysis"],
    ...(isVideo
      ? ([
          ["Video codec", file?.videoCodec ?? "Not recorded for this analysis"],
          ["Audio", file ? (file.audioCodec ? file.audioCodec : "No audio track") : "Not recorded for this analysis"],
          ["Frame rate", file?.frameRate ? `${Math.round(file.frameRate * 100) / 100} fps` : "Not recorded for this analysis"],
          ["Bitrate", file?.bitrateKbps ? `${file.bitrateKbps} kbps` : "Not recorded for this analysis"],
        ] as [string, string][])
      : []),
  ];
  const TECH_WORD: Record<string, string> = { pass: "Passed", fail: "Failed", unverified: "Unable to verify", na: "Not applicable" };
  const TECH_CLS: Record<string, string> = { pass: r.stateReady, fail: r.stateRisk, unverified: r.stateInfo, na: r.stateInfo };

  const technical = (
    <>
      <div className={r.hero}>
        <div className={`${r.overlayCard} ${r.overlayCardFlow}`}>
          <p className={r.overlayKicker}>PLACEMENT PREVIEW</p>
          {/* Each assessed placement's frame and margins over the creative, drawn whole at its own shape (never cropped). */}
          <PlacementPreview placements={assessments.map((a) => a.platform)} url={frameUrl} width={asset.width ?? null} height={asset.height ?? null} isVideo={isVideo} />
        </div>
        <div className={r.techCard}>
          <p className={r.overlayKicker}>TECHNICAL REVIEW</p>
          <h2 className={r.techTitle}>Safe areas &amp; crop checks</h2>
          <p className={r.techLede}>Check that interface controls and crops don’t hide key content.</p>
          {platformNotes.map(({ a, s, title, body }) => (
            <div key={a.platform} className={r.placementNote}>
              <p className={r.pk}>{PLATFORM_LABEL[a.platform].toUpperCase()}</p>
              <p className={r.pt}>{title}</p>
              <p className={r.pb}>{body}</p>
              <span className={`${r.state} ${s.cls}`}>{s.label}</span>
            </div>
          ))}
          <div className={r.legend}>
            <i />
            In the preview: dashed is where key content should stay; shaded is what the interface may cover.
          </div>
        </div>
      </div>
      <div className={r.specs}>
        <section className={r.specPanel} aria-label="File as measured">
          <p className={r.overlayKicker}>FILE AS MEASURED</p>
          <dl className={r.specList}>
            {specRows.filter(([, v]) => !v.startsWith("Not recorded for")).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {specRows.some(([, v]) => v.startsWith("Not recorded for")) && (
            <p className={r.noteRule}>{(() => { const missing = specRows.filter(([, v]) => v.startsWith("Not recorded for")).map(([k]) => k.toLowerCase()); return `${missing.join(", ").replace(/^./, (c) => c.toUpperCase())} ${missing.length === 1 ? "was" : "were"} not recorded for this analysis (${missing.length === 1 ? "it is" : "they are"} recorded from methodology 3.0).`; })()}</p>
          )}
          <p className={r.noteRule}>Read from the file, not estimated.</p>
        </section>
        <section className={r.specPanel} aria-label="Requirements by placement">
          <p className={r.overlayKicker}>REQUIREMENTS BY PLACEMENT</p>
          {assessments.map((a) => (
            <details key={a.platform} className={r.reqGroup} open={assessments.length === 1}>
              <summary className={r.explainSummary}>
                {PLATFORM_LABEL[a.platform]} · {a.technical.filter((t) => t.status === "pass").length} passed
                {a.technical.some((t) => t.status === "fail") ? ` · ${a.technical.filter((t) => t.status === "fail").length} failed` : ""}
                {a.technical.some((t) => t.status === "unverified") ? ` · ${a.technical.filter((t) => t.status === "unverified").length} unable to verify` : ""}
              </summary>
              <ul className={r.reqList}>
                {a.technical.map((t) => (
                  <li key={t.name}>
                    <span className={r.reqHead}>
                      <b>{displayName(t.name)}</b>
                      <span className={`${r.state} ${TECH_CLS[t.status]}`}>{TECH_WORD[t.status]}</span>
                    </span>
                    <span className={r.reqBody}>{t.evidence}</span>
                    {t.references.length > 0 && (
                      <span className={r.reqSource}>
                        Source:{" "}
                        {t.references.slice(0, 2).map((ref, i) => (
                          <Fragment key={ref.url}>
                            {i > 0 && ", "}
                            <a href={ref.url} target="_blank" rel="noreferrer">
                              {ref.label}
                            </a>
                          </Fragment>
                        ))}
                        {t.verifiedOn ? ` · checked ${t.verifiedOn}` : ""}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          ))}
          <p className={r.noteRule}>Passed and failed are against published platform requirements. Not applicable means no requirement is recorded; unable to verify is never counted as a pass or a failure.</p>
        </section>
      </div>
      <div className={r.body}>
        {list(
          technicalRecs,
          passedTechnical ? { where: "Requirements", title: passedTechnical.name, body: passedTechnical.evidence } : null,
          "SECONDARY CHECKS",
          "Export details",
          recCountText(recCounts(technicalRecs), "export recommendation", "export recommendations"),
        )}
        <div className={r.side}>
          <aside className={`${r.sideCard} ${r.note2}`}>
            <p className={r.sideKicker} style={{ color: "var(--ws-accent-text)" }}>
              PLACEMENT QA
            </p>
            <p className={r.noteTitle}>Before sign-off</p>
            <p className={r.noteBody}>Open each placement preview. Check the call to action, text, and product framing on a smaller screen.</p>
            <p className={r.noteRule}>Recheck after the final crop or export.</p>
          </aside>
        </div>
      </div>
    </>
  );

  // Several placements: what they share is said once, and what differs stays visible per placement (never folded into one word).
  const across = consolidateFindings(assessments);
  const statusWord = (kind: "technical" | "strategic", status: string) => (kind === "technical" ? TECHNICAL_LABEL[status as keyof typeof TECHNICAL_LABEL] : STRATEGIC_LABEL[status as keyof typeof STRATEGIC_LABEL]) ?? status;
  const acrossCard =
    assessments.length > 1 && (across.shared.length > 0 || across.differing.length > 0) ? (
      <aside className={`${r.sideCard} ${r.note2}`} aria-label="Findings across placements">
        <p className={r.sideKicker}>ACROSS PLACEMENTS</p>
        {across.shared.length > 0 && (
          <>
            <p className={r.noteTitle}>Shared by all {assessments.length}</p>
            <p className={r.noteBody}>{across.shared.map((x) => displayName(x.name)).join(", ")}</p>
          </>
        )}
        {across.differing.length > 0 && (
          <>
            <p className={r.noteTitle}>Differs by placement</p>
            {across.differing.map((d) => (
              <p key={`${d.kind}:${d.name}`} className={r.noteBody}>
                <b>{displayName(d.name)}</b>: {d.byPlacement.map((x) => `${PLATFORM_LABEL[x.platform]} ${statusWord(d.kind, x.status).toLowerCase()}`).join(" · ")}
              </p>
            ))}
          </>
        )}
      </aside>
    ) : null;

  const readyCount = readyOf(assessments);
  const platform = (
    <>
      <div className={r.hero}>
        <div className={r.matrix}>
          <div className={r.matrixHead}>
            <div>
              <p className={r.overlayKicker}>PLATFORM REVIEW</p>
              <h2 className={r.techTitle}>Placement readiness</h2>
              <p className={r.techLede}>Compare by placement and see what to adjust before publishing.</p>
            </div>
            <div className={r.matrixChips}>
              {/* Readiness is a creative judgement: an analysis that could not be scored has no ready or review counts. */}
              {!scored ? (
                <span className={`${r.matrixChip} ${r.stateInfo}`}>Readiness not available</span>
              ) : (
              <span className={`${r.matrixChip} ${r.stateReady}`}>
                {readyCount} of {assessments.length} ready
              </span>
              )}
              {scored && (["Review", "Not verified", "Not met"] as const).map((word) => {
                const n = assessments.filter((a) => stateOf(a).label === word).length;
                const probe = assessments.find((a) => stateOf(a).label === word);
                return n > 0 && probe ? (
                  <span key={word} className={`${r.matrixChip} ${stateOf(probe).cls}`}>
                    {n} {word.toLowerCase()}
                  </span>
                ) : null;
              })}
            </div>
          </div>
          <div className={r.table} role="table" aria-label="Placement readiness">
            <div className={`${r.tr} ${r.th}`} role="row">
              <span role="columnheader">PLACEMENT</span>
              <span role="columnheader">FOR THIS PLACEMENT</span>
              <span role="columnheader">STATUS</span>
            </div>
            {platformNotes.map(({ a, s, weakness, strength }) => (
              <div key={a.platform} className={r.tr} role="row">
                <span className={r.trName} role="cell">
                  {PLATFORM_LABEL[a.platform]}
                  <span className={r.trScore}>{scored ? `Readiness ${Math.round(a.readiness)}` : "Not scored"}</span>
                </span>
                {scored ? (
                <span className={r.trGuide} role="cell">
                  <b>{weakness ? `Improve: ${weakness}` : "No placement-specific weakness"}</b>
                  <span>{strength ? `Strongest here: ${strength}` : "No placement-specific strength recorded"}</span>
                </span>
                ) : (
                // The verified file facts stay; the creative judgement is said to be unavailable, never implied to have passed.
                <span className={r.trGuide} role="cell">
                  <b>Creative suitability not assessed</b>
                  <span>{upperFirst(v3TechnicalNote(a))}</span>
                </span>
                )}
                <span role="cell">
                  <span className={`${r.state} ${scored ? s.cls : r.stateInfo}`}>
                    {scored ? s.label : "Not assessed"}
                  </span>
                </span>
              </div>
            ))}
          </div>
          <p className={r.matrixNote}>Readiness is creative suitability for the placement. Hard requirements (file, shape, length) are on the Technical tab.</p>
        </div>
      </div>
      <div className={r.body}>
        {list(
          platformRecs,
          null,
          "PLATFORM FINDINGS",
          "Placement-specific edits",
          recCountText(recCounts(platformRecs)),
          undefined,
          placementListState({
            assessed: scored,
            placementSpecific: platformRecs.length,
            sharedChanges: creativeRecs.filter((x) => !x.optional && !platformRecs.includes(x)).length,
            technicalOpen: technicalRecs.filter((x) => !x.optional).length,
            placementsNeedingReview: assessments.length - readyCount,
            placements: assessments.length,
          })?.text,
        )}
        <div className={r.side}>
          <aside className={`${r.sideCard} ${r.note2}`}>
            <p className={r.sideKicker} style={{ color: "var(--ws-accent-text)" }}>
              BEFORE PUBLISHING
            </p>
            <p className={r.noteTitle}>Preview the placements</p>
            <p className={r.noteBody}>Open {assessments.length === 1 ? `the ${PLATFORM_LABEL[assessments[0].platform]} preview` : `each preview (${assessments.map((a) => PLATFORM_LABEL[a.platform]).join(", ")})`}. Check the call to action against its controls{asset.format === "video" ? " and the caption with sound off" : ""}.</p>
            <p className={r.noteRule}>An automated scan is not platform approval.</p>
          </aside>
          {acrossCard}
        </div>
      </div>
    </>
  );

  const techBadge = recCounts(technicalRecs).changes;
  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "creative", label: "Creative" },
    { id: "technical", label: "Technical", badge: techBadge || undefined },
    { id: "platform", label: "Platform" },
  ];

  const bodies: Record<Tab, ReactNode> = { overview, creative, technical, platform };
  const SHARE_SECTIONS: { id: Tab; label: string; hint: string }[] = [
    { id: "creative", label: "Creative review", hint: "Opening, strongest moment and the edit" },
    { id: "technical", label: "Technical checks", hint: "Format, delivery and placement requirements" },
    { id: "platform", label: "Platform notes", hint: "What to check before publishing" },
  ];
  // The link's view decides how much is open when the page loads: nothing, the creative review, or everything.
  const SHARE_ORDER: Tab[] = ["overview", "creative", "technical", "platform"];
  const first = asset.platforms[0];
  // "1080 × 1080 per slide" when every slide is the same size; otherwise it says so.
  const sizeNote = (() => {
    const sizes = [...new Set(slides.filter((x) => x.width && x.height).map((x) => `${x.width} × ${x.height}`))];
    return sizes.length === 1 ? `${sizes[0]} per slide` : sizes.length > 1 ? "Mixed slide sizes" : "Size not recorded";
  })();

  const content = (
    <div className={r.page} data-appbar="report">
      {!shared && (
        <nav className={r.crumbs} aria-label="Breadcrumb">
          <Link href="/signal">Analyses</Link>
          <Icon name="crumb" w={12} h={12} />
          <span>{title}</span>
        </nav>
      )}

      <div className={r.titleRow}>
        <div className={r.titleBlock}>
          {shared && <p className={r.kicker}>{p.clientName ? `Creative assessment · ${p.clientName}` : "Creative assessment"}</p>}
          <div className={r.chips}>
            <span className={r.where}>
              {first && <PlatformTile platform={first} size={17} />}
              {first ? (asset.platforms.length > 1 ? `${PLATFORM_LABEL[first]} +${asset.platforms.length - 1}` : PLATFORM_LABEL[first]) : ""}
            </span>
            {isCarousel ? (
              <>
                <span className={r.chip}>Carousel</span>
                <span className={r.chip}>{slides.length} slides</span>
                <span className={r.chip}>{sizeNote}</span>
              </>
            ) : (
              <>
                <span className={r.chip}>{ratioLabel(asset)}</span>
                <span className={r.chip}>{isVideo ? "Video" : "Static"}</span>
              </>
            )}
            {isVideo && duration ? <span className={r.chip}>Duration · {Math.round(duration)}s</span> : null}
          </div>
          <h1 className={r.h1} title={shared ? undefined : asset.filename}>
            <AccentTitle>{title}</AccentTitle>
          </h1>
          <p className={r.sub}>Analysed {asset.postedAt} · {scored ? band.label : "Analysis incomplete"}{complete ? " · Marked complete" : ""}</p>
        </div>
        {!shared && (
        <div className={r.actions}>
          <input ref={fileRef} type="file" accept={UPLOAD_ACCEPT} style={{ display: "none" }} onChange={(e) => void uploadRevision(e.target.files?.[0])} />
          <button type="button" className={r.btn} onClick={() => fileRef.current?.click()} disabled={uploading || !p.canEdit}>
            {uploading ? "Analysing…" : "Upload revision"}
          </button>
          {p.analysisStatus && (
            <button type="button" className={r.btn} onClick={() => void setAnalysisStatus(complete ? "in_progress" : "analysis_complete")} disabled={savingStatus || !p.canEdit}>
              {complete ? "Reopen review" : "Mark review complete"}
            </button>
          )}
          <button type="button" className={r.btn} onClick={() => setShareOpen(true)} disabled={!p.canShare || !scored} title={scored ? undefined : "Available once the analysis can be scored"}>
            Share report
          </button>
          {/* The view's one primary action only when it can be taken: an unscored analysis has no client report to export. */}
          <button type="button" className={scored ? `${r.btn} ${r.btnPrimary}` : r.btn} onClick={() => setPdfOpen(true)} disabled={!scored} title={scored ? undefined : "Available once the analysis can be scored"}>
            Export PDF
            <Icon name="export" w={14} h={14} />
          </button>
        </div>
        )}
      </div>

      {shared ? (
        <>
          {overview}
          <div className={r.shareSections}>
            {SHARE_SECTIONS.map((sec, i) => (
              <details key={sec.id} className={r.shareSection} open={i <= SHARE_ORDER.indexOf(shared.initialTab) - 1}>
                <summary className={r.shareSummary}>
                  <span>{sec.label}</span>
                  <span className={r.shareHint}>{sec.hint}</span>
                </summary>
                <div className={r.shareBody}>{bodies[sec.id]}</div>
              </details>
            ))}
          </div>
        </>
      ) : (
        <>
      <div className={r.tabs} role="tablist" aria-label="Report sections">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`${r.tab} ${tab === t.id ? r.tabOn : ""}`} onClick={() => setTab(t.id)}>
              {t.label}
              {t.badge ? <span className={r.badge}>{t.badge}</span> : null}
            </button>
          ))}
        </div>

        <div role="tabpanel">{bodies[tab]}</div>
        </>
      )}

      {!shared && p.pdf && <ExportPdfButton assetId={asset.id} filename={asset.filename} options={p.pdf} control={{ open: pdfOpen, onClose: () => setPdfOpen(false) }} />}
      {!shared && p.canShare && <ShareButton assetId={asset.id} initial={p.share ?? null} control={{ open: shareOpen, onClose: () => setShareOpen(false) }} />}
    </div>
  );

  if (!shared) return <AppMain>{content}</AppMain>;

  // The client-facing frame: the workspace's mark (or name) and who prepared it at the top, its own footer and contact line at the bottom.
  const accentStyle = shared.accent ? ({ "--ws-accent": shared.accent, "--ws-accent-text": shared.accent, "--ws-accent-hover": shared.accent, "--ws-accent-ink": inkOn(shared.accent), "--ws-accent-tint": `color-mix(in srgb, ${shared.accent} 16%, var(--ws-ground))` } as React.CSSProperties) : undefined;
  return (
    <div className={`ws ws-signal ${r.sharedPage}`} data-theme={shared.theme} style={accentStyle} suppressHydrationWarning>
      {!shared.theme && <FollowSystemTheme />}
      <header className={r.masthead}>
        {shared.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a signed Storage URL, not a static asset next/image can optimize
          <img src={shared.logoUrl} alt={shared.agencyName} className={r.mastLogo} />
        ) : (
          <span className={r.mastName}>{shared.agencyName}</span>
        )}
        {shared.preparedBy && <span className={r.mastNote}>Prepared by {shared.preparedBy}</span>}
      </header>
      <main className={r.sharedMain}>{content}</main>
      {(shared.footer || shared.contact) && (
        <footer className={r.sharedFoot}>
          {shared.footer && <span>{shared.footer}</span>}
          {shared.contact && <span>{shared.contact}</span>}
        </footer>
      )}
    </div>
  );
}

export type { Platform };
