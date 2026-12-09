"use client";

import { TYPE } from "./report-type";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Asset, Beat, Criterion, FixPlan, MomentumPoint, Platform, PlatformScore, VideoFinding } from "../../data";
import { PLATFORM_LABEL, SAFE_ZONE_THRESHOLDS, placementReadiness } from "../../data";
import type { VersionStep } from "../../live-data";
import type { ShareState } from "@/lib/signal/shares";
import { BeatTimeline, PlacementCard } from "./report-depth";
import type { PdfOptions } from "./report-pdf";
import type { AccessFlags } from "@/lib/signal/entitlements";
import { UpgradeCard } from "../../upgrade-card";
import { ReportHeader, formatTime, type TopFix, type VersionLink } from "./report-parts";
import { TechnicalSection } from "./report-assessment";
import { ReviewTab } from "./report-review";
import { BrandTab } from "./report-brand";
import type { BrandReportData } from "@/lib/signal/brand-server";
import type { ReviewData } from "@/lib/signal/review-server";
import type { CreativeContext } from "@/lib/signal/applicability";
import type { StoredCorrection } from "@/lib/signal/context-correction";
import { CreativeContextCard, TestIdeasCard } from "./report-context";
import { CriteriaBreakdown, PlacementScoreHeader } from "./report-breakdown";
import { ReportOverview } from "./report-overview";
import { objectiveLabel } from "../../methodology";
import { MODES, VISIBLE_TABS, isAnalysis, useReportView, visibleTabOf } from "./report-nav";
import { CategoryStrip } from "./category-strip";
import { Modal } from "@/components/app/modal";
import { REVIEW_LABEL } from "@/lib/signal/review";
import { FindingsList, MessagingToTest, MethodologyTab, PlacementMatrix, RecommendationsTab, TabBar, TabPanel, messagingAvailable, type FindingRow } from "./report-tab-content";
import { StrategyTab } from "./report-strategy";
import { RevisionsTab } from "./report-revisions";
import type { Recommendation } from "../../presentation";
import { type Assessment, type ExecSummary } from "../../methodology";
import { findingOutcome } from "./finding-outcome";
import { Button, AppMain, Card, Mono, appStyles as s, cx } from "@/components/app/ui";
import { Segmented } from "@/components/app/controls";

type Tick = "fail" | "good" | "neutral";

// Derived from this asset's real findings rather than hardcoded timing, so
// it's correct for any uploaded video.
function tickState(second: number, findings: { t: number; failure: boolean }[]): Tick {
  const nearby = findings.filter((f) => Math.abs(f.t - second) <= 1);
  if (nearby.some((f) => f.failure)) return "fail";
  if (nearby.length > 0) return "good";
  return "neutral";
}

const TICK_COLOR: Record<Tick, string> = { fail: "var(--ws-warn)", good: "var(--ws-grey)", neutral: "var(--ws-hairline)" };


export function VideoReport({
  asset,
  criteria,
  platformScores,
  findings,
  frames,
  durationSeconds,
  previousVersion,
  nextVersion,
  versionTrail,
  clientName,
  canShare,
  share,
  beats,
  momentum,
  fixPlan,
  creativeContext = null,
  silentFile = false,
  contextCorrection = null,
  testIdeas = [],
  assessments,
  exec,
  safeZoneFrames,
  pdf,
  access,
  recStatus,
  recommendations,
  canEdit,
  review,
  brand = null,
  canReview = false,
  canApprove = false,
}: {
  recStatus: Record<string, string>;
  recommendations: Recommendation[];
  canEdit: boolean;
  // The human review of this creative (status, notes, history, tags, classification). Null before migration 0032.
  review?: ReviewData | null;
  // The workspace's approved brand profile and the latest alignment against it. Null when there is no approved profile, and then there is no brand section.
  brand?: BrandReportData | null;
  canReview?: boolean;
  canApprove?: boolean;
  pdf: PdfOptions;
  access: AccessFlags;
  assessments: Assessment[];
  exec: ExecSummary;
  // Per-frame clearance the safe-zone result was computed from.
  safeZoneFrames: { t: number; topClearancePct: number; bottomClearancePct: number }[];
  asset: Asset;
  criteria: Criterion[];
  platformScores: PlatformScore[];
  findings: VideoFinding[];
  topFix: TopFix;
  median?: number | null;
  percentile?: number | null;
  frames?: { t: number; url: string }[];
  durationSeconds?: number;
  previousVersion?: VersionLink;
  nextVersion?: VersionLink;
  versionTrail: VersionStep[];
  clientName?: string | null;
  canShare?: boolean;
  share?: ShareState | null;
  beats: Beat[];
  momentum: MomentumPoint[];
  fixPlan: FixPlan | null;
  // How Signal read the creative, and different concepts worth testing (never scored). Both absent on analyses made before 2.2.0.
  creativeContext?: CreativeContext | null;
  // The file has no sound at all (measured from the file).
  silentFile?: boolean;
  contextCorrection?: StoredCorrection | null;
  testIdeas?: string[];
}) {
  const duration = Math.max(1, Math.round(durationSeconds ?? 18));
  const [t, setT] = useState(0);

  // The selected tab is local state so switching is instant; the URL (?tab=)
  // is kept in sync with history.replaceState (no server round trip) so a link
  // still opens on the right tab.
  const params = useSearchParams();
  const { section: tab, panel, setTab, setPanel } = useReportView(params.toString(), Boolean(review));
  // Set when the Overview links to one recommendation, so the Recommendations tab opens it.
  const [focusRec, setFocusRec] = useState<string | null>(null);

  function seekTo(next: number) {
    setT(Math.max(0, Math.min(duration, next)));
  }
  // Choosing a finding or a frame shows it: when the viewer has been scrolled out of sight (a narrow screen stacks it above
  // the list) it is brought back, and left alone when it is already visible.
  function showEvidence(next: number) {
    seekTo(next);
    requestAnimationFrame(() => {
      const el = document.getElementById("timeline-viewer");
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.bottom < 120 || r.top > window.innerHeight - 80) window.scrollTo({ top: window.scrollY + r.top - 130, behavior: "auto" });
    });
  }

  const currentFrame = frames && frames.length > 0 ? frames.reduce((closest, frame) => (Math.abs(frame.t - t) < Math.abs(closest.t - t) ? frame : closest)) : null;

  // A placement row with an empty criteria array is stale data from before a
  // criteria-set update; treat it as unusable rather than broken.
  const [selectedPlatform, setSelectedPlatform] = useState<Platform>(asset.platforms[0]);
  // The safe-zone guide can be switched off to see the whole frame.
  const [zoneOn, setZoneOn] = useState(false);
  const rawAltPlatform = platformScores.find((p) => p.platform === selectedPlatform);
  const altPlatform = rawAltPlatform && rawAltPlatform.criteria.length > 0 ? rawAltPlatform : null;
  const isStalePlatform = selectedPlatform !== asset.platforms[0] && !altPlatform;
  const active = assessments.find((a) => a.platform === (isStalePlatform ? asset.platforms[0] : selectedPlatform)) ?? assessments[0];
  const placements = placementReadiness(
    [{ platform: asset.platforms[0], score: asset.score, criteria }, ...platformScores.map((p) => ({ platform: p.platform, score: p.score, criteria: p.criteria }))],
    "video",
    durationSeconds,
    assessments,
    { silentFile }
  );
  const zone = SAFE_ZONE_THRESHOLDS[selectedPlatform];

  // Drawn from the same per-frame measurements the safe-zone result is
  // computed from, so the player and the result can never disagree.
  const nearestSafeFrame = safeZoneFrames.length > 0 ? safeZoneFrames.reduce((c, f) => (Math.abs(f.t - t) < Math.abs(c.t - t) ? f : c)) : null;
  const inViolation = !!nearestSafeFrame && Math.abs(nearestSafeFrame.t - t) <= 1 && (nearestSafeFrame.topClearancePct < zone.topPct || nearestSafeFrame.bottomClearancePct < zone.bottomPct);

  // One authoritative answer: a narrated "failure" for something rated Strong
  // is shown as an observation.
  const rows: (FindingRow & { t: number })[] = findings.map((f) => ({
    id: f.id,
    t: f.t,
    criterion: f.criterion,
    body: f.body,
    ...findingOutcome(f.criterion, f.failure, active),
  }));

  // Server-built, validated and plan-limited: the one brief every surface reads.
  const recs = recommendations;
  // Where each recommendation stands. Held here so the Overview, the Recommendations view and the human-review count read the same values.
  const [liveStatus, setLiveStatus] = useState<Record<string, string>>(recStatus);
  const changeStatus = (id: string, next: string | null) =>
    setLiveStatus((p) => {
      const n = { ...p };
      if (next === null) delete n[id];
      else n[id] = next;
      return n;
    });
  const openRecs = recs.filter((r) => (liveStatus[r.id] ?? "outstanding") === "outstanding" || liveStatus[r.id] === "in_progress").length;


  const playerWidth = (() => {
    // The preview takes the file's own shape: a 16:9 video is drawn 16:9.
    const r = asset.width && asset.height ? asset.width / asset.height : 9 / 16;
    return r >= 1.2 ? 520 : r >= 0.9 ? 380 : 340;
  })();
  const ratio = asset.width && asset.height ? asset.width / asset.height : 9 / 16;

  // The creative as sampled frames (never as video): on the Overview a light version (frame, strip, two controls, one honest line);
  // on the Timeline the full evidence viewer.
  // The Overview preview always shows the first sampled frame, a defined default: a frame chosen in Evidence stays there and never turns up here unannounced.
  const firstFrame = frames && frames.length > 0 ? frames.reduce((a, b) => (b.t < a.t ? b : a)) : null;
  const renderPlayer = (variant: "overview" | "timeline") => {
    const full = variant === "timeline";
    const shownFrame = full ? currentFrame : firstFrame;
    const shownAt = full ? t : (firstFrame?.t ?? 0);
    return (
    <div style={{ minWidth: 0, width: "100%", display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Sized by the viewport as well as the file: a portrait creative is capped so the controls below it stay on screen. */}
      <div style={{ position: "relative", width: `min(100%, calc(min(${full ? "54vh" : "46vh"}, ${full ? 520 : 440}px) * ${ratio}))`, marginInline: "auto" }}>
        <div className={s.tile} style={{ aspectRatio: String(ratio), borderRadius: "var(--ws-radius)" }} role="img" aria-label={shownFrame ? `Frame at ${formatTime(shownFrame.t)}` : "No frame preview"}>
          {shownFrame ? (
            // eslint-disable-next-line @next/next/no-img-element -- a signed Supabase Storage URL, not a static asset next/image can optimize
            <img src={shownFrame.url} alt="" className={s.tileImg} />
          ) : (
            <span className={cx(s.emo, s.tileEmoji)} style={{ fontSize: 104 }} aria-hidden="true">
              🎬
            </span>
          )}
          <span className={cx(s.mono, s.tileChip)}>
            {formatTime(shownAt)} / {formatTime(duration)}
          </span>
          {full && zoneOn && <span className={cx(s.mono, s.tileLabel)}>Safe zone · {PLATFORM_LABEL[selectedPlatform]}</span>}
          {full && inViolation && (
            <span className={cx(s.mono, s.tileChip)} style={{ top: "auto", bottom: 10, background: "var(--ws-warn)", color: "var(--ws-warn-ink)" }}>
              Outside safe zone
            </span>
          )}
        </div>
        {/* Safe-zone guide: the area the selected platform's UI chrome leaves free. */}
        {full && zoneOn && <div style={{ position: "absolute", left: 10, right: 10, top: `${zone.topPct}%`, bottom: `${zone.bottomPct}%`, border: "1.5px dashed var(--ws-accent)", borderRadius: "var(--ws-radius-sm)", pointerEvents: "none" }} aria-hidden="true" />}
      </div>
      {full && (
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {/* One keyboard-operable slider for the whole strip. The marks are decoration:
            they were once a button each, which made a 60-second video 61 tab stops. */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Video timeline"
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={t}
          aria-valuetext={`${formatTime(t)} of ${formatTime(duration)}. ${moment(t)}`}
          onKeyDown={(e) => {
            const flagged = rows.filter((f) => f.failure).map((f) => Math.round(f.t)).sort((x, y) => x - y);
            const step = e.shiftKey ? 5 : 1;
            let next: number | null = null;
            if (e.key === "ArrowRight" || e.key === "ArrowUp") next = t + step;
            else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = t - step;
            else if (e.key === "Home") next = 0;
            else if (e.key === "End") next = duration;
            else if (e.key === "PageDown" || e.key === "]") next = flagged.find((x) => x > t) ?? null;
            else if (e.key === "PageUp" || e.key === "[") next = [...flagged].reverse().find((x) => x < t) ?? null;
            if (next === null) return;
            e.preventDefault();
            setT(Math.max(0, Math.min(duration, next)));
          }}
          onPointerDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const at = (clientX: number) => Math.max(0, Math.min(duration, Math.round(((clientX - rect.left) / rect.width) * duration)));
            setT(at(e.clientX));
            const move = (ev: PointerEvent) => setT(at(ev.clientX));
            const up = () => {
              window.removeEventListener("pointermove", move);
              window.removeEventListener("pointerup", up);
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
          }}
          style={{ position: "relative", display: "flex", gap: 3, touchAction: "none", cursor: "pointer", borderRadius: 6, padding: 2 }}
          className={s.scrubber}
        >
          {Array.from({ length: duration + 1 }, (_, i) => i).map((second) => {
            const state = tickState(second, rows);
            return (
              <span
                key={second}
                aria-hidden="true"
                style={{ flex: 1, height: 26, borderRadius: 4, background: TICK_COLOR[state], opacity: state === "neutral" ? 1 : 0.85, boxShadow: second === t ? "0 0 0 2px var(--ws-accent)" : "none" }}
              />
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Button variant="ghost" size="sm" onClick={() => setZoneOn((v) => !v)} aria-pressed={zoneOn}>
            Safe zone: {zoneOn ? "on" : "off"}
          </Button>
          {/* The previous and next flagged buttons belong to the Timeline; the Overview keeps one control. */}
          {full && (
            <>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Previous flagged moment"
                onClick={() => {
                  const prev = [...rows].filter((f) => f.failure && Math.round(f.t) < t).sort((x, y) => y.t - x.t)[0];
                  if (prev) setT(Math.round(prev.t));
                }}
              >
                {full ? "Previous flagged" : "‹ Flagged"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Next flagged moment"
                onClick={() => {
                  const next = [...rows].filter((f) => f.failure && Math.round(f.t) > t).sort((x, y) => x.t - y.t)[0];
                  if (next) setT(Math.round(next.t));
                }}
              >
                {full ? "Next flagged" : "Flagged ›"}
              </Button>
            </>
          )}
          {full && (
            <details style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
              <summary style={{ cursor: "pointer", display: "flex", alignItems: "center", minHeight: 36 }}>Keyboard shortcuts</summary>
              <span style={{ display: "block", marginTop: 4, lineHeight: 1.5 }}>Arrow keys step by a second, Shift by five, Page Up and Page Down jump between flagged moments.</span>
            </details>
          )}
        </div>
        <div style={{ display: full ? "flex" : "none", gap: 12, fontSize: 11, color: "var(--ws-ink-45)", flexWrap: "wrap" }}>
          <span><span style={{ color: "var(--ws-grey)" }}>■</span> Strength</span>
          <span><span style={{ color: "var(--ws-hairline-strong)" }}>■</span> Nothing flagged</span>
          <span><span style={{ color: "var(--ws-warn)" }}>■</span> To improve</span>
        </div>
      </div>
      )}
      <span style={{ fontSize: 12, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>
        {full
          ? `Sampled-frame preview · ${frames?.length ?? 0} analysed frames. Motion between frames is not available, and the original video isn’t kept.`
          : `Sampled frame · ${frames?.length ?? 0} analysed. This is not video playback.`}
      </span>
      {!full && (
        <div>
          <Button variant="ghost" size="sm" onClick={() => setTab("timeline")}>
            Inspect frames and safe zone
          </Button>
        </div>
      )}
      {full && (
        <Card style={{ padding: "12px 14px", gap: 4, borderRadius: "var(--ws-radius)" }}>
          <Mono style={{ fontSize: 10, color: "var(--ws-accent)" }}>At {formatTime(t)}</Mono>
          <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>
            {rows.find((f) => Math.abs(f.t - t) <= 1)?.body ?? "Nothing flagged at this frame."}
          </span>
          {/* The task whose own evidence is at this moment, so a finding leads straight to what to do about it. */}
          {(() => {
            const task = recs.find((r) => (r.primaryTimestamps.length > 0 ? r.primaryTimestamps : r.timestamps).some((x) => Math.abs(x - t) <= 1));
            return task ? (
              <button type="button" onClick={() => setTab("recommendations")} style={{ all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", minHeight: 24, fontSize: 13, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3 }}>
                Recommended action: {task.title}
              </button>
            ) : null;
          })()}
        </Card>
      )}
    </div>
    );
  };

  // What is flagged at a given second, for the timeline's spoken value.
  function moment(second: number): string {
    const near = rows.filter((f) => Math.abs(f.t - second) <= 1);
    if (near.length === 0) return "Nothing flagged here.";
    const bad = near.filter((f) => f.failure).length;
    return bad > 0 ? `${bad} thing${bad === 1 ? "" : "s"} to improve here.` : `${near.length} strength${near.length === 1 ? "" : "s"} here.`;
  }

  const platformPicker =
    asset.platforms.length > 1 ? (
      <Segmented label="Placement" value={selectedPlatform} onChange={setSelectedPlatform} options={asset.platforms.map((p) => ({ value: p, label: PLATFORM_LABEL[p] }))} />
    ) : null;

  return (
    <AppMain className={s.reportMain}>
      <ReportHeader asset={asset} pdf={pdf} previousVersion={previousVersion} nextVersion={nextVersion} clientName={clientName} canShare={canShare} share={share} canRename={canEdit} versions={{ count: versionTrail.length, index: Math.max(0, versionTrail.findIndex((v) => v.current)), onOpen: () => setPanel("revisions") }} review={review ? { label: REVIEW_LABEL[review.status], onOpen: () => setPanel("review") } : null} />
      <TabBar tabs={VISIBLE_TABS.map((x) => (x.id === "recommendations" && openRecs > 0 ? { ...x, label: `Recommendations · ${openRecs}` } : x))} active={visibleTabOf(tab)} onChange={setTab} />

      <TabPanel id="overview" active={tab}>
        <ReportOverview
          viewer={renderPlayer("overview")}
          viewerWidth={playerWidth}
          assessments={assessments}
          selectedPlatform={selectedPlatform}
          onSelectPlatform={setSelectedPlatform}
          stale={isStalePlatform ? `${PLATFORM_LABEL[selectedPlatform]} hasn’t been scored with the current criteria yet, so the primary placement is shown. Upload a revision to refresh it.` : null}
          recs={recs}
            recStatus={liveStatus}
          onOpenTab={setTab}
          onOpenRecommendation={(id) => {
            setFocusRec(`${id}#${Date.now()}`);
            setTab("recommendations");
          }}
        />
      </TabPanel>

      <TabPanel id="recommendations" active={tab}>
        <RecommendationsTab
          focus={focusRec}
          assetId={asset.id}
          recs={recs}
          status={liveStatus}
          onStatusChange={changeStatus}
          frames={frames ?? []}
          assessment={assessments[0]}
          readiness={exec.readiness}
          canEdit={canEdit}
          onViewEvidence={(at) => { seekTo(at); setTab("timeline"); }}
          upgrade={!access.detailedBriefs || !access.messagingRecommendations ? access.upgradeTo : null}
        />
      </TabPanel>








      {isAnalysis(tab) && (
        <div role="tabpanel" id="panel-analysis" aria-labelledby="tab-analysis" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          {/* One toolbar: which view of the analysis, and (for the checks) which placement they are for. */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 24px", alignItems: "center" }}>
            <Segmented label="Analysis view" value={tab} onChange={setTab} options={MODES.map((m) => ({ value: m.section, label: m.label }))} />
            {tab === "assessment" && platformPicker}
          </div>
          {tab === "strategy" && (
            <>
        <StrategyTab
          assessment={active}
          context={<CreativeContextCard context={creativeContext} objective={asset.objective ? objectiveLabel(asset.objective) : null} strategic={active.strategic} assetId={asset.id} canEdit={canReview} correction={contextCorrection} />}
          structure={access.beatByBeat ? <BeatTimeline beats={beats} momentum={momentum} duration={duration} onSeek={(at) => { seekTo(at); setTab("timeline"); }} /> : <UpgradeCard upgradeTo={access.upgradeTo} />}
          placements={
            assessments.length > 1 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <PlacementCard placements={placements} />
        {access.crossPlacementComparison ? (
                <details>
                  <summary style={{ cursor: "pointer", fontSize: 15, fontWeight: 600 }}>Compare every placement side by side</summary>
                  <div style={{ marginTop: 12 }}>
                    <PlacementMatrix assessments={assessments} />
                  </div>
                </details>
              ) : asset.platforms.length > 1 ? (
                <UpgradeCard upgradeTo={access.upgradeTo} title="Compare every placement at once." body={`See how this creative scores across all of your placements side by side with Signal ${access.upgradeTo}.`} />
              ) : null}
</div>
            ) : null
          }
          testing={
            testIdeas.length > 0 || messagingAvailable(fixPlan?.hookLines ?? [], fixPlan?.ctaLines ?? [], asset.objective) ? (
              <>
                <TestIdeasCard ideas={testIdeas} />
                <MessagingToTest hookLines={fixPlan?.hookLines ?? []} ctaLines={fixPlan?.ctaLines ?? []} format="video" objective={asset.objective} />
              </>
            ) : null
          }
          brand={brand ? <BrandTab assetId={asset.id} data={brand} canCheck={canReview} /> : null}
        />
            </>
          )}
          {tab === "assessment" && (
            <>
        <PlacementScoreHeader assessment={active} isPrimary={active.platform === asset.platforms[0]} />
        <CriteriaBreakdown results={active.strategic} />
        <TechnicalSection results={active.technical} platform={active.platform} />
        <details style={{ borderTop: "1px solid var(--ws-hairline)", padding: "14px 0" }}>
          <summary style={{ cursor: "pointer", fontSize: 16, fontWeight: 700, minHeight: 32, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, listStyle: "none" }}>
            <span>How scoring works</span>
            <span aria-hidden="true" style={{ fontWeight: 400, color: "var(--ws-ink-45)", fontSize: 13 }}>Show</span>
          </summary>
          <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 24 }}>
            <CategoryStrip assessment={active} />
            <MethodologyTab
          assessments={assessments}
          objective={asset.objective ?? "general"}
          methodologyVersion={asset.methodologyVersion ?? "1.0.0"}
          platforms={asset.platforms}
          format="video"
          sampledFrames={frames?.length ?? 0}
          durationSeconds={durationSeconds}
        />

          </div>
        </details>
            </>
          )}
          {tab === "timeline" && (
            <>
        {/* At least a screen tall, so the workspace can always be scrolled to the top of the window with its viewer and controls in full view. */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start", minHeight: "calc(100vh - 56px)" }}>
          <div id="timeline-viewer" style={{ position: "sticky", top: 72, flex: `0 1 ${playerWidth}px`, width: playerWidth, minWidth: 0 }}>{renderPlayer("timeline")}</div>
          <div style={{ flex: "1 1 460px", minWidth: 0, display: "flex", flexDirection: "column", gap: 20 }}>
            <h3 style={TYPE.section}>Findings</h3>
            <FindingsList
              findings={rows}
              assessment={active}
              onSeek={showEvidence}
              activeT={t}
              frames={frames}
              ratio={ratio}
            />
            {frames && frames.length > 0 && (
              <details style={{ borderTop: "1px solid var(--ws-hairline)", padding: "14px 0" }}>
                <summary style={{ cursor: "pointer", fontSize: 15, fontWeight: 600, listStyle: "none", display: "flex", justifyContent: "space-between", gap: 12 }}>
                  <span>Frames analysed</span>
                  <span style={{ fontWeight: 400, fontSize: 13, color: "var(--ws-ink-45)" }}>{frames.length} sampled frames</span>
                </summary>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))", gap: 10, marginTop: 14 }}>
                  {frames.map((f) => (
                    <button key={f.t} type="button" onClick={() => showEvidence(f.t)} style={{ all: "unset", cursor: "pointer", display: "flex", flexDirection: "column", gap: 4 }}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- signed Supabase Storage URL */}
                      <img src={f.url} alt={`Frame at ${formatTime(f.t)}`} style={{ width: "100%", aspectRatio: String(ratio), objectFit: "cover", borderRadius: "var(--ws-radius-sm)", outline: Math.abs(f.t - t) <= 1 ? "2px solid var(--ws-accent)" : "none" }} />
                      <span className={cx(s.mono, s.tabular)} style={{ fontSize: 10, color: "var(--ws-ink-45)" }}>
                        {formatTime(f.t)}
                      </span>
                    </button>
                  ))}
                </div>
              </details>
            )}
          </div>
        </div>
            </>
          )}
        </div>
      )}

      {panel === "revisions" && (
        <Modal title="Revision history" width={760} onClose={() => setPanel(null)}>
          <RevisionsTab steps={versionTrail} heading={false} />
        </Modal>
      )}
      {review && panel === "review" && (
        <Modal title="Human review" width={880} onClose={() => setPanel(null)}>
          <ReviewTab assetId={asset.id} data={review} canReview={canReview} canApprove={canApprove} aiScore={asset.score} outstanding={openRecs} revision={versionTrail.length > 1 ? `Revision ${versionTrail.findIndex((v) => v.current) + 1} of ${versionTrail.length}` : "Original"} />
        </Modal>
      )}
    </AppMain>
  );
}
