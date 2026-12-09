"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Asset, Criterion, FixPlan, Platform, PlatformScore, StaticFinding } from "../../data";
import { PLATFORM_LABEL, SAFE_ZONE_THRESHOLDS, placementReadiness } from "../../data";
import type { VersionStep } from "../../live-data";
import type { ShareState } from "@/lib/signal/shares";
import { PlacementCard } from "./report-depth";
import type { PdfOptions } from "./report-pdf";
import type { AccessFlags } from "@/lib/signal/entitlements";
import { UpgradeCard } from "../../upgrade-card";
import { ReportHeader, type TopFix, type VersionLink } from "./report-parts";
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
import { AppMain, Button, Mono, appStyles as s, cx } from "@/components/app/ui";
import { Segmented } from "@/components/app/controls";

const MARKER_STYLE: Record<StaticFinding["marker"], { bg: string; fg: string; label: string }> = {
  B: { bg: "var(--ws-warn)", fg: "var(--ws-warn-ink)", label: "B" },
  A: { bg: "var(--ws-paper)", fg: "var(--ws-paper-ink)", label: "A" },
  check: { bg: "var(--ws-accent)", fg: "var(--ws-accent-ink)", label: "✓" },
};

// Static images have no timeline, so their findings tab is called Findings.

export function StaticReport({
  asset,
  criteria,
  platformScores,
  findings,
  assetUrl,
  previousVersion,
  nextVersion,
  versionTrail,
  clientName,
  canShare,
  share,
  fixPlan,
  creativeContext = null,
  contextCorrection = null,
  testIdeas = [],
  assessments,
  exec,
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
  asset: Asset;
  criteria: Criterion[];
  platformScores: PlatformScore[];
  findings: StaticFinding[];
  topFix: TopFix;
  median?: number | null;
  percentile?: number | null;
  assetUrl?: string | null;
  previousVersion?: VersionLink;
  nextVersion?: VersionLink;
  versionTrail: VersionStep[];
  clientName?: string | null;
  canShare?: boolean;
  share?: ShareState | null;
  fixPlan: FixPlan | null;
  // How Signal read the creative, and different concepts worth testing (never scored). Both absent on analyses made before 2.2.0.
  creativeContext?: CreativeContext | null;
  contextCorrection?: StoredCorrection | null;
  testIdeas?: string[];
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Local state so switching is instant; the URL (?tab=) is synced without a
  // server round trip so a link still opens on the right tab.
  const params = useSearchParams();
  const { section: tab, panel, setTab, setPanel } = useReportView(params.toString(), Boolean(review));
  // Set when the Overview links to one recommendation, so the Recommendations tab opens it.
  const [focusRec, setFocusRec] = useState<string | null>(null);

  // A row with an empty criteria array is stale data from before a criteria-set
  // update; treat it as unusable rather than broken.
  const [selectedPlatform, setSelectedPlatform] = useState<Platform>(asset.platforms[0]);
  const rawAltPlatform = platformScores.find((p) => p.platform === selectedPlatform);
  const altPlatform = rawAltPlatform && rawAltPlatform.criteria.length > 0 ? rawAltPlatform : null;
  const isStalePlatform = selectedPlatform !== asset.platforms[0] && !altPlatform;
  const placements = placementReadiness(
    [{ platform: asset.platforms[0], score: asset.score, criteria }, ...platformScores.map((p) => ({ platform: p.platform, score: p.score, criteria: p.criteria }))],
    "static",
    undefined,
    assessments
  );

  const active = assessments.find((a) => a.platform === (isStalePlatform ? asset.platforms[0] : selectedPlatform)) ?? assessments[0];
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

  // The preview takes the image's own shape, so the finding markers sit on the
  // same spot as in the original.
  const staticRatio = asset.width && asset.height ? asset.width / asset.height : 4 / 5;
  const staticWidth = staticRatio >= 1.2 ? 520 : staticRatio >= 0.9 ? 400 : 340;
  const zone = SAFE_ZONE_THRESHOLDS[selectedPlatform];

  const rows: FindingRow[] = findings.map((f) => ({
    id: f.id,
    t: null,
    marker: f.marker === "check" ? "✓" : f.marker,
    criterion: f.criterion,
    body: f.body,
    ...findingOutcome(f.criterion, f.marker === "B", active),
  }));

  const platformPicker =
    asset.platforms.length > 1 ? (
      <Segmented label="Placement" value={selectedPlatform} onChange={setSelectedPlatform} options={asset.platforms.map((p) => ({ value: p, label: PLATFORM_LABEL[p] }))} />
    ) : null;

  // The image alone by default; the safe-zone guide and the finding markers appear when it is inspected.
  const renderPreview = (inspect: boolean) => (
        <div style={{ minWidth: 0, width: "100%", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ position: "relative", width: `min(100%, calc(min(46vh, 440px) * ${staticRatio}))`, marginInline: "auto" }}>
            <div className={s.tile} style={{ aspectRatio: String(staticRatio), borderRadius: "var(--ws-radius)" }} role="img" aria-label={asset.filename}>
              {assetUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- a signed Supabase Storage URL, not a static asset next/image can optimize
                <img src={assetUrl} alt="" className={s.tileImg} />
              ) : (
                <span className={cx(s.emo, s.tileEmoji)} style={{ fontSize: 80 }} aria-hidden="true">
                  🖼️
                </span>
              )}
              {inspect && <span className={cx(s.mono, s.tileLabel)}>Safe zone · {PLATFORM_LABEL[selectedPlatform]}</span>}
            </div>
            {inspect && (
            <div
              style={{ position: "absolute", left: 10, right: 10, top: `${zone.topPct}%`, bottom: `${zone.bottomPct}%`, border: "1.5px dashed var(--ws-accent)", borderRadius: "var(--ws-radius-sm)", pointerEvents: "none" }}
              aria-hidden="true"
            />
            )}
            {inspect && findings.map((finding) => {
              const style = MARKER_STYLE[finding.marker];
              const active = hoveredId === finding.id;
              if (finding.marker === "B") {
                return (
                  <div
                    key={finding.id}
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      top: `${finding.region.top}%`,
                      left: `${finding.region.left}%`,
                      width: `${finding.region.width}%`,
                      height: `${finding.region.height}%`,
                      borderRadius: 4,
                      border: `${active ? 2.5 : 1.5}px solid ${style.bg}`,
                      background: active ? "var(--ws-warn-tint)" : "transparent",
                      zIndex: active ? 3 : 2,
                    }}
                  >
                    <span className={s.mono} style={{ position: "absolute", top: -10, left: 4, fontSize: 9, padding: "3px 6px", borderRadius: 4, background: style.bg, color: style.fg }}>
                      B · CTA outside
                    </span>
                  </div>
                );
              }
              const cx0 = finding.region.left + finding.region.width / 2;
              const cy0 = finding.region.top + finding.region.height / 2;
              return (
                <div
                  key={finding.id}
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    top: `${cy0}%`,
                    left: `${cx0}%`,
                    width: 26,
                    height: 26,
                    margin: "-13px 0 0 -13px",
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    fontWeight: 700,
                    background: style.bg,
                    color: style.fg,
                    boxShadow: active ? "0 0 0 3px var(--ws-accent)" : "none",
                    transform: active ? "scale(1.25)" : "scale(1)",
                    zIndex: active ? 3 : 2,
                    transition: "transform 0.15s ease",
                  }}
                >
                  {style.label}
                </div>
              );
            })}
          </div>
          <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.4 }}>{inspect ? "Single-frame overlay. No timeline: nothing in a static ad changes over time." : "The image as analysed."}</span>
          {!inspect && (
            <div>
              <Button variant="ghost" size="sm" onClick={() => setTab("timeline")}>
                Inspect findings and safe zone
              </Button>
            </div>
          )}
        </div>
  );

  return (
    <AppMain className={s.reportMain}>
      <ReportHeader asset={asset} pdf={pdf} previousVersion={previousVersion} nextVersion={nextVersion} clientName={clientName} canShare={canShare} share={share} canRename={canEdit} versions={{ count: versionTrail.length, index: Math.max(0, versionTrail.findIndex((v) => v.current)), onOpen: () => setPanel("revisions") }} review={review ? { label: REVIEW_LABEL[review.status], onOpen: () => setPanel("review") } : null} />
      <TabBar tabs={VISIBLE_TABS.map((x) => (x.id === "recommendations" && openRecs > 0 ? { ...x, label: `Recommendations · ${openRecs}` } : x))} active={visibleTabOf(tab)} onChange={setTab} />

      <TabPanel id="overview" active={tab}>
        <ReportOverview
          viewer={renderPreview(false)}
          viewerWidth={staticWidth}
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
          frames={[]}
          assessment={assessments[0]}
          readiness={exec.readiness}
          onViewEvidence={() => setTab("assessment")}
          upgrade={!access.detailedBriefs || !access.messagingRecommendations ? access.upgradeTo : null}
          canEdit={canEdit}
        />
      </TabPanel>








      {isAnalysis(tab) && (
        <div role="tabpanel" id="panel-analysis" aria-labelledby="tab-analysis" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          {/* One toolbar: which view of the analysis, and (for the checks) which placement they are for. */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 24px", alignItems: "center" }}>
            <Segmented label="Analysis view" value={tab} onChange={setTab} options={MODES.map((m) => ({ value: m.section, label: m.id === "evidence" ? "Findings" : m.label }))} />
            {tab === "assessment" && platformPicker}
          </div>
          {tab === "strategy" && (
            <>
        <StrategyTab
          assessment={active}
          context={<CreativeContextCard context={creativeContext} objective={asset.objective ? objectiveLabel(asset.objective) : null} strategic={active.strategic} assetId={asset.id} canEdit={canReview} correction={contextCorrection} />}
          structure={null}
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
                <MessagingToTest hookLines={fixPlan?.hookLines ?? []} ctaLines={fixPlan?.ctaLines ?? []} format="static" objective={asset.objective} />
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
          format="static"
          sampledFrames={0}
        />

          </div>
        </details>
            </>
          )}
          {tab === "timeline" && (
            <>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
          <div style={{ position: "sticky", top: 72, flex: `0 1 ${staticWidth}px`, width: staticWidth, minWidth: 0 }}>{renderPreview(true)}</div>
          <div style={{ flex: "1 1 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
            <Mono className={s.cardLabel} style={{ fontSize: 11 }}>
              Findings · where on the image
            </Mono>
            <FindingsList findings={rows} assessment={active} onHover={setHoveredId} sampledNote="Each marker points to the region of the image the finding is about." />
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
