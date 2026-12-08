"use client";

import { useState } from "react";
import { countChips, reportCounts, type Recommendation } from "@/app/signal/presentation";
import type { AccessFlags } from "@/lib/signal/entitlements";
import { ToastProvider } from "@/components/ws-toast";
import { Card, Chip, Mono, appStyles as s, cx } from "@/components/app/ui";
import type { Asset, Beat, Criterion, FixPlan, MomentumPoint, PlatformScore, StaticFinding, VideoFinding } from "@/app/signal/data";
import { PLATFORM_LABEL, placementReadiness } from "@/app/signal/data";
import { useCountUp, useRevealed } from "@/app/signal/report/[id]/score-reveal";
import { ScoreCard, TopFixCard, formatChip, formatTime, type TopFix } from "@/app/signal/report/[id]/report-parts";
import { ExecutiveSummary, PlatformOverview, StrategicSection, TechnicalSection } from "@/app/signal/report/[id]/report-assessment";
import type { Assessment, ExecSummary } from "@/app/signal/methodology";
import { SIGNAL_ACCENT, type ReportMode } from "@/app/signal/report-branding";
import type { OutputSummary } from "@/lib/signal/output-summary";
import type { CreativeContext } from "@/lib/signal/applicability";
import { CreativeContextCard, TestIdeasCard } from "@/app/signal/report/[id]/report-context";
import { BeatTimeline, FixPlanCard, PlacementCard } from "@/app/signal/report/[id]/report-depth";

// How the page is branded: the same modes as the PDF. In white-label mode no
// Signal or Creos Labs text appears anywhere on the page.
export type SharedBrand = {
  mode: ReportMode;
  agencyName: string;
  logoUrl: string | null;
  clientName: string | null;
  // "[Client] — Creative report": the page heading, same as the tab title.
  heading: string;
  // The creative's own name, never presented as the report title.
  subtitle: string | null;
  preparedBy: string | null;
  accent: string;
  footer: string;
  contact: string | null;
};

// The report a client sees from a share link: the same score, checks, fix
// plan and findings the team sees, read-only and under the agency's own name.
// What stays out: the revision history, the library, anything that edits, and
// how this asset compares with the rest of the agency's work.
export function SharedReport({
  brand,
  asset,
  criteria,
  platformScores,
  findings,
  topFix,
  frames,
  assetUrl,
  durationSeconds,
  beats,
  momentum,
  fixPlan,
  access,
  recommendations,
  assessments,
  exec,
  summary,
  creativeContext,
  objectiveText,
}: {
  // The same authoritative summary the internal report and the PDF read.
  summary: OutputSummary;
  creativeContext: CreativeContext | null;
  objectiveText: string | null;
  assessments: Assessment[];
  exec: ExecSummary;
  brand: SharedBrand;
  asset: Asset;
  criteria: Criterion[];
  platformScores: PlatformScore[];
  findings: VideoFinding[] | StaticFinding[];
  topFix: TopFix;
  frames?: { t: number; url: string }[];
  assetUrl: string | null;
  durationSeconds?: number;
  beats: Beat[];
  momentum: MomentumPoint[];
  fixPlan: FixPlan | null;
  access: AccessFlags;
  recommendations: Recommendation[];
}) {
  const isVideo = asset.format === "video";
  const duration = Math.max(1, Math.round(durationSeconds ?? 18));
  const [t, setT] = useState(0);
  const [platform, setPlatform] = useState(asset.platforms[0]);
  const alt = platformScores.find((p) => p.platform === platform && p.criteria.length > 0) ?? null;
  const displayCriteria = alt ? alt.criteria : criteria;
  const score = alt ? alt.score : asset.score;

  const displayScore = useCountUp(score);
  const revealed = useRevealed();
  const active = assessments.find((a) => a.platform === (alt ? platform : asset.platforms[0])) ?? assessments[0];
  // The same revision brief and counts as the signed-in report. The brief is
  // trimmed to what the owning account's plan includes, exactly as it is there.
  const sharedRecs = recommendations;
  const counts = reportCounts(assessments[0], sharedRecs);
  const chips = countChips(counts);
  const placements = placementReadiness(
    [{ platform: asset.platforms[0], score: asset.score, criteria }, ...platformScores.map((p) => ({ platform: p.platform, score: p.score, criteria: p.criteria }))],
    asset.format,
    durationSeconds,
    assessments
  );

  return (
    <ToastProvider>
      <div className="ws" style={{ minHeight: "100vh", ["--ws-accent" as string]: brand.accent !== SIGNAL_ACCENT ? brand.accent : undefined }}>
        <div style={{ maxWidth: 960, margin: "0 auto", padding: "40px 20px 80px", display: "flex", flexDirection: "column", gap: 24 }}>
          {/* Whose report this is, and who it's for. */}
          <header style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
            {brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a signed Supabase Storage URL, not a static asset next/image can optimize
              <img src={brand.logoUrl} alt={brand.agencyName || brand.clientName || "Logo"} style={{ maxHeight: 40, maxWidth: 240, objectFit: "contain" }} />
            ) : (
              <span className={s.disp} style={{ fontSize: 24, letterSpacing: "-0.02em", textTransform: "none" }}>
                {brand.agencyName}
              </span>
            )}
            <Mono className={s.cardLabel} style={{ fontSize: 11 }}>
              {[brand.clientName ? `Prepared for ${brand.clientName}` : null, brand.preparedBy ? `Prepared by ${brand.preparedBy}` : null, asset.postedAt].filter(Boolean).join(" · ")}
            </Mono>
          </header>

          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
            <h1 className={s.disp} style={{ margin: 0, fontSize: 28, letterSpacing: "-0.02em", textTransform: "none" }}>
              {brand.heading}
            </h1>
            {brand.subtitle && <span style={{ fontSize: 15, color: "var(--ws-ink-60)" }}>{brand.subtitle}</span>}
            <Chip variant="outline">{formatChip(asset)}</Chip>
            {asset.campaign && <Chip variant="soft">{asset.campaign}</Chip>}
            <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>{asset.platforms.map((p) => PLATFORM_LABEL[p]).join(" + ")}</span>
          </div>

          <ExecutiveSummary exec={exec} counts={counts} />
          {summary.placements.length > 1 && (
            <section aria-label="Placements" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Placements</h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
                {summary.placements.map((p) => (
                  <div key={p.platform} style={{ display: "flex", flexDirection: "column", gap: 4, padding: "12px 14px", borderRadius: "var(--ws-radius)", border: "1px solid var(--ws-hairline)" }}>
                    <span style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                      <span style={{ fontSize: 14, fontWeight: 700 }}>{p.label}</span>
                      <span style={{ fontSize: 22, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{p.readiness}</span>
                    </span>
                    <span style={{ fontSize: 12, color: "var(--ws-ink-60)" }}>{p.isPrimary ? "Primary · " : ""}Technical: {p.technical.label.toLowerCase()}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
          <CreativeContextCard context={creativeContext} objective={objectiveText} strategic={assessments[0].strategic} />
          <TestIdeasCard ideas={summary.testIdeas} />
          <ScoreCard
            score={displayScore}
            scoreLabel={String(score)}
            chips={chips}
            caption={`Readiness · ${asset.format} · ${active.technical.length + active.strategic.length} checks`}
            note="Assessed against the requirements and best practice for this format and where it will run."
            platforms={asset.platforms}
            selectedPlatform={platform}
            onSelectPlatform={setPlatform}
            revealed={revealed}
            stale={null}
          />
          {isVideo && frames && frames.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <Mono className={s.cardLabel} style={{ fontSize: 11 }}>
                Frames analysed
              </Mono>
              <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.45 }}>Sampled frames from the creative, not the full video. The original video isn’t kept, so what happens between frames isn’t shown.</span>
              <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4 }}>
                {frames.map((frame) => {
                  const flagged = (findings as VideoFinding[]).some((f) => f.failure && Math.abs(f.t - frame.t) <= 1);
                  return (
                    <figure key={frame.t} style={{ margin: 0, flex: "none", display: "flex", flexDirection: "column", gap: 6 }}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- signed Supabase Storage URL */}
                      <img src={frame.url} alt={`Frame at ${formatTime(frame.t)}`} style={{ height: 200, width: "auto", borderRadius: "var(--ws-radius-sm)", display: "block", outline: flagged ? "2px solid var(--ws-warn)" : "none" }} />
                      <figcaption className={cx(s.mono, s.tabular)} style={{ fontSize: 10, color: flagged ? "var(--ws-warn)" : "var(--ws-ink-45)" }}>
                        {formatTime(frame.t)}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            </div>
          )}

          {!isVideo && assetUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- signed Supabase Storage URL
            <img src={assetUrl} alt={brand.subtitle ?? "Creative"} style={{ maxHeight: 520, maxWidth: "100%", width: "auto", borderRadius: "var(--ws-radius)", alignSelf: "flex-start" }} />
          )}

          {isVideo && beats.length > 0 && <BeatTimeline beats={beats} momentum={momentum} duration={duration} t={t} onSeek={setT} />}

          <PlatformOverview assessments={assessments} format={asset.format} />
          <PlacementCard placements={placements} />

          <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-start" }}>
            <div style={{ flex: "1 1 340px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
              <TopFixCard topFix={topFix} />
              <FixPlanCard fixPlan={fixPlan} topFix={topFix} criteria={displayCriteria} format={asset.format} withheld={!access.detailedBriefs} />
            </div>
            <div style={{ flex: "1 1 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
              <TechnicalSection results={active.technical} platform={active.platform} />
              <StrategicSection results={active.strategic} />
            </div>
          </div>

          {findings.length > 0 && (
            <Card style={{ gap: 4 }}>
              <Mono className={s.cardLabel} style={{ fontSize: 11 }}>
                Findings
              </Mono>
              {isVideo
                ? (findings as VideoFinding[]).map((f) => (
                    <div key={f.id} style={{ display: "flex", gap: 12, padding: "12px 0", borderTop: "1px solid var(--ws-hairline)" }}>
                      <span className={cx(s.mono, s.tabular)} style={{ flex: "none", fontSize: 10, padding: "4px 6px", borderRadius: "var(--ws-radius-sm)", height: "fit-content", background: f.failure ? "var(--ws-warn)" : "var(--ws-surface-header)", color: f.failure ? "var(--ws-warn-ink)" : "var(--ws-ink)" }}>
                        {formatTime(f.t)}
                      </span>
                      <span style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                        <span style={{ fontSize: 13, fontWeight: 700 }}>{f.criterion}</span>
                        <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>{f.body}</span>
                      </span>
                    </div>
                  ))
                : (findings as StaticFinding[]).map((f) => (
                    <div key={f.id} style={{ display: "flex", flexDirection: "column", gap: 3, padding: "12px 0", borderTop: "1px solid var(--ws-hairline)" }}>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>{f.criterion}</span>
                      <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>{f.body}</span>
                    </div>
                  ))}
            </Card>
          )}

          <footer style={{ paddingTop: 20, borderTop: "1px solid var(--ws-hairline)", fontSize: 13, color: "var(--ws-ink-45)" }}>
            {[brand.agencyName, brand.footer, brand.contact].filter(Boolean).join(" · ")}
          </footer>
        </div>
      </div>
    </ToastProvider>
  );
}
