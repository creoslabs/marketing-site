"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ToastProvider } from "@/components/ws-toast";
import { Chip } from "@/components/app/ui";
import type { Asset, Criterion, FixPlan, MomentumPoint, Beat, PlatformScore, StaticFinding, VideoFinding, Platform } from "@/app/signal/data";
import { PLATFORM_LABEL } from "@/app/signal/data";
import type { AccessFlags } from "@/lib/signal/entitlements";
import { readinessTier, type Assessment, type ExecSummary } from "@/app/signal/methodology";
import { categoryScores, displayName, readinessTone, RECOMMENDATION_TYPE_LABEL, timestampLabel, type Recommendation } from "@/app/signal/presentation";
import { SIGNAL_ACCENT, type ReportMode } from "@/app/signal/report-branding";
import type { OutputSummary } from "@/lib/signal/output-summary";
import type { CreativeContext } from "@/lib/signal/applicability";
import { placementState, TECH_STATUS_LABEL } from "@/lib/signal/placement-state";
import { strategicHeadline } from "@/lib/signal/headline";
import { CreativeContextCard } from "@/app/signal/report/[id]/report-context";
import { CriteriaBreakdown } from "@/app/signal/report/[id]/report-breakdown";
import { TechnicalSection } from "@/app/signal/report/[id]/report-assessment";
import { formatChip } from "@/app/signal/report/[id]/report-parts";
import { formatClock } from "@/app/signal/format";

// How the page is branded: the same modes as the PDF. In white-label mode no Signal or Creos Labs text appears anywhere on the page.
export type SharedBrand = {
  mode: ReportMode;
  agencyName: string;
  logoUrl: string | null;
  clientName: string | null;
  // "[Client] — Creative assessment": the page heading, same as the tab title.
  heading: string;
  // The creative's own name, never presented as the report title.
  subtitle: string | null;
  preparedBy: string | null;
  accent: string;
  footer: string;
  contact: string | null;
};

// Read-only presentations of one saved analysis. The same findings, scores and recommendations in each; only how much is shown differs.
export type ShareView = "executive" | "production" | "comprehensive";
const VIEWS: { id: ShareView; label: string; blurb: string }[] = [
  { id: "executive", label: "Executive", blurb: "The result, the placements and the main priorities." },
  { id: "production", label: "Creative production", blurb: "Every editing instruction, with its evidence and timestamps." },
  { id: "comprehensive", label: "Comprehensive", blurb: "The full assessment, technical verification and methodology." },
];
export const isShareView = (v: unknown): v is ShareView => v === "executive" || v === "production" || v === "comprehensive";

// In the order they appear on the page: the placements come before the action plan, so the navigation follows the page.
const SECTIONS = [
  { id: "summary", label: "Summary" },
  { id: "placements", label: "Placements" },
  { id: "action-plan", label: "Action plan" },
  { id: "evidence", label: "Evidence" },
  { id: "assessment", label: "Assessment" },
] as const;

const CSS = `
.sr { --sr-max: 1240px; }
.sr-wrap { max-width: var(--sr-max); margin: 0 auto; padding: 0 clamp(16px, 3vw, 40px); }
.sr section[id] { scroll-margin-top: 76px; }
.sr-nav { position: sticky; top: 0; z-index: 30; background: var(--ws-ground); border-bottom: 1px solid var(--ws-hairline); }
.sr-nav-in { display: flex; align-items: center; gap: 4px; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
.sr-nav-in::-webkit-scrollbar { display: none; }
.sr-nav a { flex: none; padding: 14px 14px; font-size: 14px; font-weight: 500; color: var(--ws-ink-60); text-decoration: none; box-shadow: inset 0 -2px 0 transparent; white-space: nowrap; }
.sr-nav a[aria-current="true"] { color: var(--ws-ink); font-weight: 700; box-shadow: inset 0 -2px 0 var(--ws-accent); }
.sr-nav a:focus-visible, .sr button:focus-visible, .sr summary:focus-visible { outline: 2px solid var(--ws-accent); outline-offset: 2px; }
.sr-hero { display: flex; flex-direction: row-reverse; justify-content: flex-end; flex-wrap: wrap; gap: 28px 56px; align-items: flex-start; }
.sr-grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr)); gap: 28px 40px; }
.sr-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); gap: 12px; }
.sr-frames { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 10px; }
.sr h2 { margin: 0; font-size: clamp(20px, 2.2vw, 24px); font-weight: 700; letter-spacing: -0.01em; }
.sr p { max-width: 68ch; }
@media (max-width: 640px) { .sr-nav a { padding: 12px 10px; font-size: 13px; } .sr-score { display: none !important; } }
`;

const TONE = { good: "var(--ws-success)", amber: "var(--ws-amber)", bad: "var(--ws-error)" } as const;
const firstSentence = (t: string, max = 200) => {
  const m = t.trim().match(/^(.+?[.!?])(\s|$)/);
  return (m ? m[1] : t.trim()).slice(0, max);
};

export function SharedReport({
  brand,
  asset,
  findings,
  frames,
  assetUrl,
  assessments,
  recommendations,
  summary,
  creativeContext,
  objectiveText,
  silentFile,
  initialView = "executive",
}: {
  assessments: Assessment[];
  exec: ExecSummary;
  brand: SharedBrand;
  summary: OutputSummary;
  creativeContext: CreativeContext | null;
  objectiveText: string | null;
  asset: Asset;
  criteria: Criterion[];
  platformScores: PlatformScore[];
  findings: VideoFinding[] | StaticFinding[];
  topFix: unknown;
  frames?: { t: number; url: string }[];
  assetUrl: string | null;
  durationSeconds?: number;
  beats: Beat[];
  momentum: MomentumPoint[];
  fixPlan: FixPlan | null;
  access: AccessFlags;
  recommendations: Recommendation[];
  silentFile?: boolean;
  initialView?: ShareView;
}) {
  const isVideo = asset.format === "video";
  const [view, setView] = useState<ShareView>(initialView);
  const [platform, setPlatform] = useState<Platform>(asset.platforms[0]);
  const [selT, setSelT] = useState<number | null>(frames && frames.length > 0 ? frames[0].t : null);
  const [active, setActive] = useState<string>("summary");
  const evidenceRef = useRef<HTMLElement>(null);

  const primary = assessments[0];
  const shown = assessments.find((a) => a.platform === platform) ?? primary;
  const state = useMemo(() => placementState(shown), [shown]);
  const isPrimary = shown.platform === primary.platform;
  const tone = readinessTone(state.readiness);
  const top = recommendations.find((r) => r.kind === "top") ?? recommendations[0] ?? null;
  const { headline, summary: lead } = strategicHeadline(state, top?.title ?? null);
  const states = summary.placements;
  const vf = isVideo ? (findings as VideoFinding[]) : [];
  const flaggedAt = (t: number) => vf.some((f) => f.failure && Math.abs(f.t - t) <= 1);
  const cur = frames && frames.length > 0 ? frames.reduce((c, f) => (Math.abs(f.t - (selT ?? 0)) < Math.abs(c.t - (selT ?? 0)) ? f : c)) : null;
  const curIdx = cur && frames ? frames.findIndex((f) => f.t === cur.t) : -1;
  const frameNear = (t: number | null) => (t === null || !frames || frames.length === 0 ? null : frames.reduce((c, f) => (Math.abs(f.t - t) < Math.abs(c.t - t) ? f : c)));
  const ratio = asset.width && asset.height ? asset.width / asset.height : 9 / 16;
  const viewerW = ratio >= 1.2 ? 560 : ratio >= 0.9 ? 440 : 340;

  // The section being read: the last one whose top has reached just under the sticky bar, or the final one at the foot of the page.
  // (Tracking by position rather than by what intersects a band, because a short section can fall between bands and never register.)
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const els = SECTIONS.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e);
      if (els.length === 0) return;
      const atFoot = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let current = els[0].id;
      for (const el of els) if (el.getBoundingClientRect().top <= 120) current = el.id;
      setActive(atFoot ? els[els.length - 1].id : current);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [view]);

  function showEvidence(t: number) {
    setSelT(t);
    evidenceRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
  }
  function changeView(next: ShareView) {
    setView(next);
    const url = new URL(window.location.href);
    if (next === "executive") url.searchParams.delete("view");
    else url.searchParams.set("view", next);
    window.history.replaceState(null, "", url);
  }

  const shownRecs = view === "executive" ? recommendations.slice(0, 3) : recommendations;
  const detail = view !== "executive";
  const cats = categoryScores(shown);
  const accent = brand.accent !== SIGNAL_ACCENT ? brand.accent : undefined;

  return (
    <ToastProvider>
      <style>{CSS}</style>
      <div className="ws sr" style={{ minHeight: "100vh", ["--ws-accent" as string]: accent }}>
        {/* 1. Branded header. */}
        <header className="sr-wrap" style={{ paddingTop: 28, paddingBottom: 20, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            {brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a signed Supabase Storage URL, not a static asset next/image can optimize
              <img src={brand.logoUrl} alt={brand.agencyName || brand.clientName || "Logo"} style={{ maxHeight: 40, maxWidth: 240, objectFit: "contain" }} />
            ) : (
              <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>{brand.agencyName}</span>
            )}
            <span style={{ fontSize: 13, color: "var(--ws-ink-60)", textAlign: "right" }}>
              {[brand.clientName ? `Prepared for ${brand.clientName}` : null, brand.preparedBy ? `Prepared by ${brand.preparedBy}` : null, asset.postedAt].filter(Boolean).join(" · ")}
            </span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <h1 style={{ margin: 0, fontSize: "clamp(26px, 3.4vw, 36px)", lineHeight: 1.15, letterSpacing: "-0.02em", fontWeight: 700 }}>{brand.heading}</h1>
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>{[brand.subtitle, formatChip(asset), objectiveText, asset.campaign].filter(Boolean).join(" · ")}</span>
          </div>
        </header>

        {/* Section navigation: compact, sticky, with the score kept in view. */}
        <nav className="sr-nav" aria-label="Report sections">
          <div className="sr-wrap sr-nav-in">
            {SECTIONS.map((s) => (
              <a key={s.id} href={`#${s.id}`} aria-current={active === s.id ? "true" : undefined}>
                {s.label}
              </a>
            ))}
            <span className="sr-score" style={{ marginLeft: "auto", flex: "none", display: "flex", alignItems: "center", gap: 8, fontSize: 13, whiteSpace: "nowrap", color: "var(--ws-ink-60)" }}>
              <b style={{ fontSize: 18, color: "var(--ws-ink)", fontVariantNumeric: "tabular-nums" }}>{summary.primary.score}</b> {PLATFORM_LABEL[primary.platform]}
            </span>
          </div>
        </nav>

        <main className="sr-wrap" style={{ paddingTop: 32, paddingBottom: 72, display: "flex", flexDirection: "column", gap: 56 }}>
          {/* How much to show. */}
          <div role="radiogroup" aria-label="Report view" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            {VIEWS.map((v) => (
              <button key={v.id} type="button" role="radio" aria-checked={view === v.id} onClick={() => changeView(v.id)} title={v.blurb} style={{ cursor: "pointer", font: "inherit", fontSize: 13, padding: "6px 14px", borderRadius: 999, border: `1px solid ${view === v.id ? "var(--ws-accent)" : "var(--ws-hairline-strong)"}`, background: view === v.id ? "var(--ws-accent-tint)" : "transparent", color: "var(--ws-ink)" }}>
                {v.label}
              </button>
            ))}
            <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>{VIEWS.find((v) => v.id === view)?.blurb}</span>
          </div>

          {/* 2. The creative and the result. */}
          <section id="summary" aria-label="Summary" className="sr-hero">
            <div style={{ flex: "1 1 380px", minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ws-ink-60)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                {PLATFORM_LABEL[shown.platform]} · {isPrimary ? "primary placement" : "selected placement"}
              </span>
              <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontSize: "clamp(56px, 7vw, 84px)", lineHeight: 0.9, fontWeight: 800, letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums" }} aria-label={`Readiness ${state.readiness} out of 100`}>
                  {state.readiness}
                </span>
                <span style={{ fontSize: 18, color: "var(--ws-ink-45)" }}>/100</span>
                <span style={{ display: "inline-flex", gap: 6, fontSize: 15, fontWeight: 700, color: TONE[tone] }}>
                  <span aria-hidden="true">{tone === "good" ? "✓" : tone === "amber" ? "!" : "✕"}</span>
                  {readinessTier(state.readiness)}
                </span>
              </div>
              {!isPrimary && <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>Primary placement ({PLATFORM_LABEL[primary.platform]}): {summary.primary.score}. That is the headline score for this creative.</span>}
              <h2 style={{ fontSize: "clamp(24px, 2.8vw, 32px)", lineHeight: 1.2, maxWidth: 620 }}>{headline}</h2>
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, color: "var(--ws-ink-60)" }}>{lead}</p>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "var(--ws-ink-60)", display: "flex", gap: 8 }}>
                <span aria-hidden="true">{state.technical.status === "verified" ? "✓" : "○"}</span>
                <span>{state.technical.basis.note ?? state.technical.basis.line}</span>
              </p>
              {top && (
                <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "14px 16px", borderRadius: "var(--ws-radius)", border: "1px solid var(--ws-hairline-strong)", background: "var(--ws-surface)", maxWidth: 620 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "var(--ws-ink-60)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Do this first</span>
                  <a href="#action-plan" style={{ fontSize: 18, fontWeight: 700, color: "var(--ws-ink)", textDecoration: "none" }}>
                    {top.title} →
                  </a>
                </div>
              )}
              <span style={{ fontSize: 12, color: "var(--ws-ink-45)", maxWidth: 620 }}>Readiness rates this creative against best practice for the placement. It is not a prediction of advertising results.</span>
            </div>

            <div style={{ flex: `0 1 ${viewerW}px`, width: viewerW, maxWidth: "100%", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ width: `min(100%, calc(min(58vh, 560px) * ${ratio}))`, marginInline: "auto", aspectRatio: String(ratio), borderRadius: 14, overflow: "hidden", background: "#fff", border: "1px solid var(--ws-hairline-strong)", position: "relative" }}>
                {isVideo && cur ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed Supabase Storage URL
                  <img src={cur.url} alt={`Frame at ${formatClock(Math.floor(cur.t))}`} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
                ) : assetUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed Supabase Storage URL
                  <img src={assetUrl} alt={brand.subtitle ?? "Creative"} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
                ) : null}
                {isVideo && cur && <span style={{ position: "absolute", left: 10, top: 10, fontSize: 12, fontWeight: 600, padding: "3px 9px", borderRadius: 999, background: "rgba(0,0,0,0.78)", color: "#fff", fontVariantNumeric: "tabular-nums" }}>{formatClock(Math.floor(cur.t))}</span>}
              </div>
              {isVideo && frames && frames.length > 1 && cur && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}>
                  <button type="button" aria-label="Previous frame" disabled={curIdx <= 0} onClick={() => setSelT(frames[curIdx - 1].t)} style={navBtn}>
                    ‹
                  </button>
                  <span style={{ fontSize: 12, color: "var(--ws-ink-60)", fontVariantNumeric: "tabular-nums" }}>
                    Frame {curIdx + 1} of {frames.length}
                  </span>
                  <button type="button" aria-label="Next frame" disabled={curIdx >= frames.length - 1} onClick={() => setSelT(frames[curIdx + 1].t)} style={navBtn}>
                    ›
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* 3. Placements. */}
          <section id="placements" aria-label="Placements" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h2>Placement readiness</h2>
            <div className="sr-cards" role="radiogroup" aria-label="Choose a placement">
              {states.map((p) => {
                const on = p.platform === shown.platform;
                return (
                  <button key={p.platform} type="button" role="radio" aria-checked={on} onClick={() => setPlatform(p.platform)} style={{ all: "unset", boxSizing: "border-box", cursor: "pointer", display: "flex", flexDirection: "column", gap: 4, padding: "14px 16px", borderRadius: "var(--ws-radius)", border: `1px solid ${on ? "var(--ws-accent)" : "var(--ws-hairline)"}`, background: on ? "var(--ws-accent-tint)" : "transparent" }}>
                    <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ fontSize: 15, fontWeight: 700 }}>{p.label}</span>
                      <span style={{ fontSize: 26, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{p.readiness}</span>
                    </span>
                    <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
                      {p.isPrimary ? "Primary · " : ""}
                      {readinessTier(p.readiness)}
                    </span>
                    <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
                      Technical: {p.technical.label.toLowerCase()}
                      {p.technical.applicable > 0 ? ` (${p.technical.verified} of ${p.technical.applicable} verified)` : ""}
                    </span>
                  </button>
                );
              })}
            </div>
            <p style={{ margin: 0, fontSize: 13, color: "var(--ws-ink-60)" }}>Placements share the same strategic criteria. Their technical requirements differ, and so does how many could be verified, so read each score with its technical status.</p>
          </section>

          {/* 4. The action plan: what to change, with the frame it applies to. */}
          <section id="action-plan" aria-label="Action plan" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <h2>Action plan</h2>
            {recommendations.length === 0 ? (
              <p style={{ margin: 0, color: "var(--ws-ink-60)" }}>No changes recommended. This creative meets every check it was assessed against.</p>
            ) : (
              <>
                {view === "executive" && recommendations.length > 3 && <p style={{ margin: 0, fontSize: 14, color: "var(--ws-ink-60)" }}>The three most important of {recommendations.length} tasks. The Creative production view lists every instruction.</p>}
                <div style={{ display: "flex", flexDirection: "column" }}>
                  {shownRecs.map((r, i) => {
                    const primaryT = r.primaryTimestamps[0] ?? null;
                    const img = frameNear(r.primaryTimestamps.length > 0 ? (r.primaryTimestamps[0] + r.primaryTimestamps[r.primaryTimestamps.length - 1]) / 2 : null);
                    return (
                      <article key={r.id} style={{ display: "flex", flexWrap: "wrap", gap: "14px 24px", padding: "22px 0", borderTop: "1px solid var(--ws-hairline)" }}>
                        {img ? (
                          <button type="button" onClick={() => primaryT !== null && showEvidence(primaryT)} aria-label={`View ${timestampLabel(r.primaryTimestamps)} in the evidence`} style={{ all: "unset", cursor: "pointer", flex: "none", alignSelf: "flex-start" }}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- signed Supabase Storage URL */}
                            <img src={img.url} alt={`Frame at ${formatClock(Math.floor(img.t))}`} loading="lazy" style={{ width: detail ? 132 : 92, aspectRatio: String(ratio), objectFit: "cover", borderRadius: 10, border: "1px solid var(--ws-hairline-strong)", background: "#fff", display: "block" }} />
                          </button>
                        ) : (
                          <span aria-hidden="true" style={{ flex: "none", width: 40, fontSize: 24, fontWeight: 800, color: "var(--ws-ink-45)" }}>
                            {String(i + 1).padStart(2, "0")}
                          </span>
                        )}
                        <div style={{ flex: "1 1 360px", minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, lineHeight: 1.3 }}>{r.title}</h3>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                            <Chip variant={r.priority === "high" ? "fail" : "outline"}>{r.priority} priority</Chip>
                            <Chip variant="outline">{RECOMMENDATION_TYPE_LABEL[r.type]}</Chip>
                            {primaryT !== null && (
                              <button type="button" onClick={() => showEvidence(primaryT)} style={{ cursor: "pointer", font: "inherit", fontSize: 13, fontWeight: 600, background: "none", border: "none", padding: 0, textDecoration: "underline", textUnderlineOffset: 3, color: "var(--ws-ink)" }}>
                                {timestampLabel(r.primaryTimestamps)} · view frame
                              </button>
                            )}
                          </div>
                          {r.issue && (
                            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>
                              <b style={{ color: "var(--ws-ink)" }}>Observed.</b> {detail ? r.issue : firstSentence(r.issue)}
                            </p>
                          )}
                          {detail && r.actions.length > 0 && (
                            <div style={{ fontSize: 15, lineHeight: 1.55 }}>
                              <b>What to change</b>
                              <ol style={{ margin: "6px 0 0", paddingLeft: 22, display: "flex", flexDirection: "column", gap: 4, listStyle: "decimal" }}>
                                {r.actions.map((a) => (
                                  <li key={a.id}>{a.text}</li>
                                ))}
                              </ol>
                            </div>
                          )}
                          {detail && r.benefit && (
                            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>
                              <b style={{ color: "var(--ws-ink)" }}>Why.</b> {r.benefit}
                            </p>
                          )}
                          {detail && r.supportingTimestamps.length > 0 && <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>Also relevant: {timestampLabel(r.supportingTimestamps)}</span>}
                          {detail && r.placements.length > 0 && <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>Matters for: {r.placements.map((p) => PLATFORM_LABEL[p]).join(", ")}</span>}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          {/* 5. What is working and what is not, for the placement chosen above. */}
          {(state.strengths.length > 0 || state.improvements.length > 0) && (
            <section aria-label="Strengths and improvement areas" className="sr-grid2">
              {[
                { title: "Strengths", rows: state.strengths, empty: "No verified strengths yet." },
                { title: "Areas to improve", rows: state.improvements, empty: "Nothing flagged to improve." },
              ].map((col) => (
                <div key={col.title} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <h2 style={{ fontSize: 20 }}>
                    {col.title} · {PLATFORM_LABEL[shown.platform]}
                  </h2>
                  {col.rows.length === 0 ? (
                    <span style={{ color: "var(--ws-ink-60)" }}>{col.empty}</span>
                  ) : (
                    col.rows.map((r) => (
                      <div key={r.name} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        <span style={{ fontSize: 16, fontWeight: 600 }}>{displayName(r.name)}</span>
                        <span style={{ fontSize: 14, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>{firstSentence(r.evidence)}</span>
                      </div>
                    ))
                  )}
                </div>
              ))}
            </section>
          )}

          {/* 6. Visual evidence. One disclosure, once. */}
          <section id="evidence" ref={evidenceRef} aria-label="Evidence" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <h2>Supporting evidence</h2>
            {isVideo && frames && frames.length > 0 ? (
              <>
                <p style={{ margin: 0, fontSize: 14, color: "var(--ws-ink-60)" }}>Sampled-frame evidence from {frames.length} frames. Motion between frames is not available. An outlined frame is within a second of a flagged moment.</p>
                <div className="sr-frames" role="group" aria-label="Sampled frames">
                  {frames.map((f) => {
                    const flagged = flaggedAt(f.t);
                    const on = cur?.t === f.t;
                    return (
                      <button key={f.t} type="button" onClick={() => setSelT(f.t)} aria-label={`Frame at ${formatClock(Math.floor(f.t))}${flagged ? ", flagged" : ""}`} aria-pressed={on} style={{ all: "unset", cursor: "pointer", display: "flex", flexDirection: "column", gap: 4 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- signed Supabase Storage URL */}
                        <img src={f.url} alt="" loading="lazy" style={{ width: "100%", aspectRatio: String(ratio), objectFit: "cover", borderRadius: 8, background: "#fff", border: `${flagged || on ? 2 : 1}px solid ${on ? "var(--ws-accent)" : flagged ? "var(--ws-warn)" : "var(--ws-hairline-strong)"}`, boxSizing: "border-box", display: "block" }} />
                        <span style={{ fontSize: 12, fontVariantNumeric: "tabular-nums", color: flagged ? "var(--ws-ink)" : "var(--ws-ink-60)", fontWeight: flagged ? 700 : 400 }}>
                          {formatClock(Math.floor(f.t))}
                          {flagged ? " · flagged" : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {vf.length > 0 && (
                  <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "0 32px" }}>
                    {vf
                      .filter((f) => view !== "executive" || f.failure)
                      .slice(0, view === "executive" ? 6 : 40)
                      .map((f) => (
                        <li key={f.id} style={{ borderTop: "1px solid var(--ws-hairline)" }}>
                          <button type="button" onClick={() => setSelT(f.t)} style={{ all: "unset", cursor: "pointer", display: "flex", gap: 10, padding: "12px 0", width: "100%" }}>
                            <span style={{ flex: "none", fontSize: 12, fontWeight: 700, padding: "2px 8px", borderRadius: 999, border: `1px solid ${f.failure ? "var(--ws-warn)" : "var(--ws-hairline-strong)"}`, height: "fit-content", fontVariantNumeric: "tabular-nums" }}>{formatClock(Math.floor(f.t))}</span>
                            <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                              <span style={{ fontSize: 15, fontWeight: 600 }}>
                                {displayName(f.criterion)} <span style={{ fontWeight: 400, color: "var(--ws-ink-60)", fontSize: 13 }}>· {f.failure ? "to improve" : "strength"}</span>
                              </span>
                              <span style={{ fontSize: 14, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>{f.body}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                  </ul>
                )}
              </>
            ) : (
              <p style={{ margin: 0, fontSize: 14, color: "var(--ws-ink-60)" }}>{assetUrl ? "The creative is shown above." : "No sampled frames are stored for this creative, so there is no frame evidence to show."}</p>
            )}
          </section>

          {/* Optional creative testing concepts: production and comprehensive views only. */}
          {detail && summary.testIdeas.length > 0 && (
            <section aria-label="Creative testing concepts" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h2>Concepts worth testing</h2>
              <p style={{ margin: 0, fontSize: 14, color: "var(--ws-ink-60)" }}>Optional ideas for separate versions. They are not corrections and do not affect this creative’s readiness.</p>
              <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6, fontSize: 15, lineHeight: 1.55 }}>
                {summary.testIdeas.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          )}

          {/* 8. The detailed assessment: closed in the executive view, open in the comprehensive one. */}
          <section id="assessment" aria-label="Detailed assessment" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h2>Detailed assessment</h2>
            <CreativeContextCard context={creativeContext} objective={objectiveText} strategic={shown.strategic} />
            {cats.length > 0 && (
              <div className="sr-grid2" style={{ gap: "10px 40px" }}>
                {cats.map((c) => (
                  <div key={c.category} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ display: "flex", justifyContent: "space-between", fontSize: 15 }}>
                      <b>{c.label}</b>
                      <span style={{ fontVariantNumeric: "tabular-nums" }}>
                        {c.score} <span style={{ fontSize: 12, color: "var(--ws-ink-60)" }}>· {c.strong} of {c.total} strong</span>
                      </span>
                    </span>
                    <span style={{ height: 6, borderRadius: 3, background: "var(--ws-surface-header)", overflow: "hidden" }} aria-hidden="true">
                      <span style={{ display: "block", width: `${c.score}%`, height: "100%", background: c.score >= 70 ? "var(--ws-success)" : c.score >= 50 ? "var(--ws-amber)" : "var(--ws-error)" }} />
                    </span>
                  </div>
                ))}
              </div>
            )}
            <details open={view === "comprehensive"} key={`d-${view}`} style={{ border: "1px solid var(--ws-hairline)", borderRadius: "var(--ws-radius)", padding: "14px 18px" }}>
              <summary style={{ cursor: "pointer", fontSize: 16, fontWeight: 600 }}>Technical requirements and strategic checks · {PLATFORM_LABEL[shown.platform]}</summary>
              <div style={{ display: "flex", flexDirection: "column", gap: 20, marginTop: 14 }}>
                <p style={{ margin: 0, fontSize: 14, color: "var(--ws-ink-60)" }}>
                  Technical verification: {TECH_STATUS_LABEL[state.technical.status].toLowerCase()}. {state.technical.basis.line} Effective weighting for this placement: {state.weighting.effective.strategic}% strategic, {state.weighting.effective.technical}% technical.
                  {state.weighting.reason ? ` ${state.weighting.reason}` : ""}
                </p>
                <TechnicalSection results={shown.technical} platform={shown.platform} />
                <CriteriaBreakdown results={shown.strategic} />
                {silentFile && <p style={{ margin: 0, fontSize: 13, color: "var(--ws-ink-60)" }}>This file has no sound. Opening audio is treated as something to test, not a required change.</p>}
              </div>
            </details>
            {/* 9. Methodology and limitations. */}
            <details style={{ border: "1px solid var(--ws-hairline)", borderRadius: "var(--ws-radius)", padding: "14px 18px" }}>
              <summary style={{ cursor: "pointer", fontSize: 16, fontWeight: 600 }}>How this was scored, and its limits</summary>
              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12, fontSize: 14, lineHeight: 1.6, color: "var(--ws-ink-60)" }}>
                <p style={{ margin: 0 }}>Scoring method v{summary.methodologyVersion}. Readiness blends strategic best practice (weighted for the campaign objective) with the technical requirements that could be verified against published platform sources. Anything that could not be verified or does not apply to this creative is left out of the score, never counted as a pass or a failure.</p>
                <p style={{ margin: 0 }}>
                  {isVideo ? "Visual findings are read from a sample of frames, not continuous video. " : ""}Readiness rates the creative against best practice. It is not a prediction of advertising results.
                </p>
              </div>
            </details>
          </section>
        </main>

        <footer className="sr-wrap" style={{ paddingTop: 20, paddingBottom: 40, borderTop: "1px solid var(--ws-hairline)", display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, fontSize: 13, color: "var(--ws-ink-60)" }}>
          <span>{brand.footer}</span>
          {brand.contact && <span>{brand.contact}</span>}
        </footer>
      </div>
    </ToastProvider>
  );
}

const navBtn = { cursor: "pointer", font: "inherit", fontSize: 18, lineHeight: 1, width: 32, height: 32, borderRadius: 999, border: "1px solid var(--ws-hairline-strong)", background: "transparent", color: "var(--ws-ink)" } as const;
