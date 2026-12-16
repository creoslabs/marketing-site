import Link from "next/link";
import { Card, Mono, PageHeader, appStyles as s } from "@/components/app/ui";
import { Icon, type IconName } from "@/components/app/icons";
import { FORMAT_LABEL, type Asset } from "../data";
import { assetTitle } from "../presentation";
import { Thumb } from "../library-grid";
import { DASH_RECENT, averagesByFormat, health, insights, monthlyAverages, readinessChange, revisionImprovement, scoreDistribution, uniqueCreatives } from "@/lib/signal/dashboard";
import { REVIEW_LABEL, normaliseStatus } from "@/lib/signal/review";
import { Greeting, TodayLine } from "./greeting";
import { PlatformTile } from "./platform-tile";
import { RecentAnalyses } from "./recent-analyses";
import { aspectOf, bandOf, placementLabel, ratioLabel } from "./overview-helpers";
import { BAND_COLOUR } from "../band-colour";
import { isV3 } from "@/lib/signal/v3/config";
import { scoredOnly } from "@/lib/signal/completeness";
import o from "./overview.module.css";

// What the overview shows for a workspace. Every figure comes with the number of creatives behind it, and a section with too little
// to show is a single line saying what unlocks it, not an empty chart.

function Tile({ label, value, note, href, icon, primary }: { label: string; value: string; note: string; href?: string; icon: IconName; primary?: boolean }) {
  const body = (
    <Card style={{ padding: "16px 18px", gap: 4, height: "100%", borderColor: primary ? "var(--ws-accent-tint-border)" : undefined }}>
      <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--ws-ink-60)" }}>
        <Icon name={icon} size={14} />
        {label}
      </span>
      <span style={{ fontSize: primary ? 40 : 32, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.05 }}>{value}</span>
      <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.4 }}>{note}</span>
    </Card>
  );
  return href ? (
    <Link href={href} style={{ display: "block", color: "inherit" }} aria-label={`${label}: ${value}. ${note}. Open the filtered library`}>
      {body}
    </Link>
  ) : (
    body
  );
}

function Trend({ points }: { points: { month: string; average: number; n: number }[] }) {
  const W = 560;
  const H = 150;
  const pad = 28;
  const x = (i: number) => pad + (i / Math.max(1, points.length - 1)) * (W - pad * 2);
  const y = (v: number) => H - pad - (v / 100) * (H - pad * 2);
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.average).toFixed(1)}`).join(" ");
  const label = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-AU", { month: "short", timeZone: "UTC" });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Average readiness by month: ${points.map((p) => `${label(p.month)} ${p.average} from ${p.n} creatives`).join(", ")}`} style={{ width: "100%", height: "auto", maxHeight: 190 }}>
      {[0, 50, 100].map((g) => (
        <g key={g}>
          <line x1={pad} x2={W - pad} y1={y(g)} y2={y(g)} stroke="var(--ws-hairline)" />
          <text x={4} y={y(g) + 4} fontSize="10" fill="var(--ws-ink-45)">{g}</text>
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--ws-accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <g key={p.month}>
          <circle cx={x(i)} cy={y(p.average)} r={4} fill="var(--ws-accent)" />
          <text x={x(i)} y={H - 8} fontSize="10" textAnchor="middle" fill="var(--ws-ink-45)">{label(p.month)}</text>
          <text x={x(i)} y={y(p.average) - 10} fontSize="11" textAnchor="middle" fill="var(--ws-ink)">{p.average}</text>
        </g>
      ))}
    </svg>
  );
}

// The readiness score as a half-ring, 0 to 100. The number and "of 100" sit inside it; the ring is the same figure drawn, not extra data.
function Gauge({ score }: { score: number }) {
  const value = Math.max(0, Math.min(100, Math.round(score)));
  const arc = "M 8.40479 55.9944 A 47.595 47.595 0 0 1 103.595 55.9944";
  return (
    <div className={o.gauge} role="img" aria-label={`Readiness ${value} out of 100`}>
      <svg width="112" height="61.5938" viewBox="0 0 112 61.5938" fill="none" aria-hidden="true">
        <path d={arc} stroke="var(--sg-track)" strokeWidth="9.79901" strokeLinecap="round" />
        {value > 0 && <path d={arc} stroke={BAND_COLOUR[bandOf(value).tone as keyof typeof BAND_COLOUR]} strokeWidth="9.79901" strokeLinecap="round" pathLength={100} strokeDasharray={`${value} 100`} />}
      </svg>
      <span className={o.gaugeNum}>{value}</span>
      <span className={o.gaugeOf}>/ 100</span>
    </div>
  );
}

// The monthly average as a small line, with its first and last month named. The full chart, with every value, is below.
function Spark({ points }: { points: { month: string; average: number; n: number }[] }) {
  const W = 246;
  const H = 46;
  const lo = Math.min(...points.map((p) => p.average));
  const hi = Math.max(...points.map((p) => p.average));
  const x = (i: number) => (i / Math.max(1, points.length - 1)) * W;
  const y = (v: number) => (hi === lo ? 22 : 38.3 - ((v - lo) / (hi - lo)) * (38.3 - 4.6));
  const pts = points.map((p, i) => ({ x: x(i), y: y(p.average) }));
  // A smooth line through the points (Catmull-Rom turned into Bezier curves).
  let line = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    line += ` C${c1.x.toFixed(1)},${c1.y.toFixed(1)} ${c2.x.toFixed(1)},${c2.y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  const month = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-AU", { month: "short", timeZone: "UTC" });
  return (
    <div className={o.spark}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Average readiness by month: ${points.map((p) => `${month(p.month)} ${p.average} from ${p.n} creatives`).join(", ")}`} preserveAspectRatio="none" style={{ height: H }}>
        <defs>
          <linearGradient id="overview-spark-fill" x1="0" y1="4.6" x2="0" y2={H} gradientUnits="userSpaceOnUse">
            <stop stopColor="var(--sg-status-good)" stopOpacity="0.24" />
            <stop offset="1" stopColor="var(--sg-status-good)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line} L${W},${H} L0,${H} Z`} fill="url(#overview-spark-fill)" />
        <path d={line} fill="none" stroke="var(--sg-status-good)" strokeWidth="1.64143" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className={o.sparkAxis} aria-hidden="true">
        <span>{month(points[0].month)}</span>
        <span>{month(points[points.length - 1].month)}</span>
      </div>
    </div>
  );
}

export function DashboardView({
  assets,
  weaknesses,
  firstName,
  canUpload = true,
  analyseHref = "/signal/analyze",
}: {
  assets: Asset[];
  weaknesses: { name: string; label: string; weak: number; applicable: number }[];
  firstName?: string | null;
  canUpload?: boolean;
  analyseHref?: string;
}) {
  const h = health(assets);
  const change = readinessChange(assets);
  const months = monthlyAverages(assets);
  const dist = scoreDistribution(assets);
  const distMax = Math.max(1, ...dist.map((d) => d.count));
  const rev = revisionImprovement(assets);
  const byFormat = averagesByFormat(assets);
  // The most common weakness has its own card; "What stands out" does not repeat it.
  const { insights: allFound, withheld } = insights({ assets, weaknesses });
  const found = allFound.filter((i) => i.id !== "weakness");

  const live = assets.filter((a) => !a.archivedAt);
  const recent = [...live].sort((a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()).slice(0, DASH_RECENT);
  // The same rule as the "Need revision" tile (under 70, not marked complete), so the two can never disagree.
  const needing = scoredOnly(uniqueCreatives(live)).filter((a) => normaliseStatus(a.reviewStatus) !== "analysis_complete" && Math.round(a.score) < 70).sort((a, b) => a.score - b.score);
  const attention = needing.slice(0, 4);
  const primaryAvg = byFormat[0];
  const latest = recent[0] ?? null;
  const latestBand = latest && latest.score !== null ? bandOf(latest.score) : null;
  const topWeakness = weaknesses[0] ?? null;

  // What cannot be drawn yet, said once.
  const notYet: string[] = [];
  if (!months) notYet.push("A monthly trend appears once creative has been assessed in at least three different months.");
  if (!rev) notYet.push("Original against revision appears once a revision has been analysed.");
  if (!change) notYet.push("The 30-day change appears once each of two 30-day periods has at least 3 creatives.");
  if (h.averageN < 3) notYet.push("The readiness distribution appears from 3 creatives.");

  // 3.0.0 keeps technical requirements outside the score (a per-placement check in the report), so its second bar is not a dash but a
  // pointer to where they are; a 2.x analysis with nothing verifiable says so in words.
  const v3Latest = !!latest && isV3(latest.methodologyVersion);
  const subScores: { label: string; value: number | null | undefined; empty?: string }[] = latest && latest.score !== null
    ? v3Latest
      ? [{ label: "Creative strategy", value: latest.strategicScore }]
      : [
          { label: "Strategic", value: latest.strategicScore },
          { label: "Technical", value: latest.technicalScore, empty: "Not verified" },
        ]
    : [];

  return (
    <>
      <PageHeader
        eyebrow={<TodayLine />}
        large
        line1={<Greeting firstName={firstName} />}
        line2={firstName || undefined}
        sub="Here’s how ready your creative is before it runs."
      />

      <section className={o.top} aria-label="Latest analysis and what to look at">
        {latest && latestBand ? (
          <article className={`${o.panel} ${o.latest}`} aria-label="Latest analysis">
            <h2 className={o.cardTitle}>
              <span className={o.dot} aria-hidden="true" />
              Latest analysis
            </h2>
            <div className={o.latestBody}>
              <Link href={`/signal/report/${latest.id}`} className={o.previewLink} aria-label={`Open the report for ${assetTitle(latest)}`}>
                <Thumb asset={latest} fit="cover" frame={{ width: "100%", aspectRatio: String(aspectOf(latest)) }} />
                <span className={o.previewShade} aria-hidden="true" />
                {/* A still from the video: no play control is drawn, because nothing here plays. */}
              </Link>
              <div className={o.details}>
                <div className={o.meta}>
                  {latest.platforms[0] && <PlatformTile platform={latest.platforms[0]} size={17} />}
                  <span>{placementLabel(latest)}</span>
                  <span className={o.tag}>{FORMAT_LABEL[latest.format]} · {ratioLabel(latest)}</span>
                </div>
                <h3 className={o.latestTitle}>{assetTitle(latest)}</h3>
                <p className={o.latestSub}>Assessed {latest.postedAt}</p>
                {latest.score === null || !latestBand ? (
                  <div className={o.tier}>
                    <span className={o.tierLabel}>Readiness</span>
                    <span className={o.tierName}>Analysis incomplete</span>
                    <span className={o.tierNote}>Not enough of the creative could be assessed for a readiness score. Open the report to retry.</span>
                  </div>
                ) : (
                <div className={o.scoreRow}>
                  <Gauge score={latest.score} />
                  <div className={o.tier}>
                    <span className={o.tierLabel}>Readiness</span>
                    <span className={o.tierName}>{latestBand.label}</span>
                    <span className={o.tierNote}>Against best practice for this placement. Not an approval.</span>
                  </div>
                </div>
                )}
                <div className={o.subs}>
                  {subScores.map((sc) => (
                    <div key={sc.label} className={o.sub}>
                      <span className={o.subName}>{sc.label}</span>
                      <span className={o.subValue}>{sc.value == null ? (sc.empty ?? "Not scored") : Math.round(sc.value)}</span>
                      <span className={o.bar} aria-hidden="true">
                        <span className={o.barFill} style={{ width: `${sc.value == null ? 0 : Math.max(0, Math.min(100, sc.value))}%`, background: sc.value == null ? undefined : BAND_COLOUR[bandOf(sc.value).tone as keyof typeof BAND_COLOUR] }} />
                      </span>
                    </div>
                  ))}
                  {v3Latest && (
                    <span className={`${o.tierNote} ${o.subsNote}`}>
                      Technical requirements are checked per placement in the report.
                    </span>
                  )}
                </div>
                <div className={o.openRow}>
                  <Link href={`/signal/report/${latest.id}`} className={o.openBtn}>
                    View full analysis
                    <Icon name="arrowRight" size={14} />
                  </Link>
                </div>
              </div>
            </div>
          </article>
        ) : (
          <article className={o.panel}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>No creative to show</h2>
            <p className={o.insightBody} style={{ marginTop: 6 }}>Archived creative is not shown here.</p>
          </article>
        )}

        <div className={o.side}>
          {canUpload && (
            <Link href={analyseHref} className={o.analyse}>
              <span className={o.analyseIcon}>
                <Icon name="upload" size={18} />
              </span>
              <span className={o.analyseText}>
                <span className={o.analyseTitle}>Analyse a new creative</span>
                <span className={o.analyseNote}>Choose a video or an image to assess</span>
                <span className={o.analyseFine}>Up to 500 MB each</span>
              </span>
            </Link>
          )}

          {topWeakness && (
            <article className={`${o.panel} ${o.insight} ${o.opportunity}`} aria-label="Most common weakness">
              <div className={o.labelRow}>
                <span className={o.label}>
                  <Icon name="alert" size={12} className={o.insightIcon} />
                  Most common weakness
                </span>
                <span className={o.chipAccent}>
                  {topWeakness.weak} of {topWeakness.applicable}
                </span>
              </div>
              <h2 className={o.insightTitle} style={{ paddingTop: 14 }}>
                {topWeakness.label}
              </h2>
              <p className={o.insightBody}>
                Found in {topWeakness.weak >= topWeakness.applicable ? `all ${topWeakness.applicable}` : `${topWeakness.weak} of the ${topWeakness.applicable}`} creatives assessed on it. A recurring pattern, not a measure of results.
              </p>
              <div className={o.cardFoot}>
                <span className={o.footNote}>Assessed on {topWeakness.applicable} creatives</span>
                <Link href={`/signal?issue=${encodeURIComponent(topWeakness.name)}`} className={o.cardLink}>
                  View these
                  <Icon name="arrowRight" size={12} />
                </Link>
              </div>
            </article>
          )}

          {(change || months) && (
          <article className={`${o.panel} ${o.insight} ${o.trend}`} aria-label="Readiness trend">
            <div className={o.labelRow}>
              <span className={o.label}>{change ? "Readiness trend" : "Readiness by month"}</span>
              {change && change.delta !== 0 && (
                <span className={`${o.delta} ${change.delta > 0 ? o.deltaUp : o.deltaDown}`}>
                  {change.delta > 0 ? "+" : "−"}
                  {Math.abs(change.delta)} pts
                </span>
              )}
            </div>
            <h2 className={o.insightTitle} style={{ paddingTop: 10 }}>
              {change ? `Average readiness is ${change.delta === 0 ? "level" : change.delta > 0 ? "up" : "down"}${change.delta === 0 ? "" : ` ${Math.abs(change.delta)} point${Math.abs(change.delta) === 1 ? "" : "s"}`}` : months ? "Average readiness by month" : "No trend yet"}
            </h2>
            <p className={o.insightBody}>
              {change
                ? `${change.current} now against ${change.previous} the 30 days before, across ${change.nCurrent} and ${change.nPrevious} creatives.`
                : months
                  ? `${months.length} months of assessed creative.`
                  : "A trend appears once creative has been assessed in three different months."}
            </p>
            {months && <Spark points={months} />}
          </article>
          )}
        </div>
      </section>

      <RecentAnalyses assets={recent} />

      <section className={o.health} aria-label="Workspace health">
        <h2 className={o.sectionTitle}>Workspace health</h2>
        <section aria-label="Creative health" className={s.dashTiles}>
          <Tile
            primary
            label={byFormat.length > 1 && primaryAvg ? `Average readiness · ${FORMAT_LABEL[primaryAvg.format]}` : "Average readiness"}
            icon="chart"
            value={primaryAvg ? String(primaryAvg.average) : "—"}
            note={primaryAvg ? byFormat.map((f) => `${FORMAT_LABEL[f.format]} ${f.average} (${f.n})`).join(" · ") + `. Placements and objectives vary. Method v${primaryAvg.method}` : "Not enough yet"}
          />
          <Tile label="Creatives assessed" icon="layers" value={String(h.unique)} note={[h.analyses !== h.unique ? `${h.analyses} analyses of ${h.unique} unique files` : "Unique files", h.incomplete > 0 ? `${h.incomplete} incomplete, not scored` : null].filter(Boolean).join(" · ")} href="/signal" />
          <Tile label="Ready to test" icon="check" value={String(h.readyToTest)} note="Readiness 85 or more. An assessment, not an approval" href="/signal?band=ready" />
          <Tile label="Need revision" icon="alert" value={String(h.needRevision)} note="Under 70 and not yet marked complete" href="/signal?band=needs_revision" />
          <Tile label="Review complete" icon="file" value={String(h.complete)} note="Marked complete by your team" href="/signal?review=analysis_complete" />
          {change && <Tile label="Change, last 30 days" icon="refresh" value={`${change.delta >= 0 ? "+" : ""}${change.delta}`} note={`${change.current} now vs ${change.previous} before (${change.nCurrent} and ${change.nPrevious} creatives)`} />}
        </section>

        <section aria-label="What stands out" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Mono className={s.cardLabel}>What stands out</Mono>
          {found.length === 0 ? (
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Nothing stands out yet. Observations appear when there is enough assessed creative to support them, and each says how many creatives it rests on.</span>
          ) : (
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))" }}>
              {found.map((i) => (
                <Card key={i.id} style={{ padding: 16, gap: 8 }}>
                  <span style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14, lineHeight: 1.5 }}>
                    <Icon name={i.tone === "attention" ? "alert" : i.tone === "positive" ? "check" : "layers"} size={16} style={{ marginTop: 3, flex: "none", color: i.tone === "attention" ? "var(--ws-amber)" : i.tone === "positive" ? "var(--ws-success)" : "var(--ws-ink-60)" }} />
                    <span>{i.text}</span>
                  </span>
                  <span style={{ fontSize: 12, color: "var(--ws-ink-45)", display: "flex", gap: 12 }}>
                    Based on {i.basis} creative{i.basis === 1 ? "" : "s"}
                    {i.href && (
                      <Link href={i.href} style={{ fontWeight: 600, color: "var(--ws-accent-text)" }}>
                        View these
                      </Link>
                    )}
                  </span>
                </Card>
              ))}
            </div>
          )}
          {withheld.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.6 }}>
              {withheld.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
        </section>

        {(months || h.averageN >= 3 || weaknesses.length > 0 || rev) && (
          <section aria-label="Quality trends" style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", alignItems: "start" }}>
            {months && (
              <Card style={{ padding: 18, gap: 10 }}>
                <Mono className={s.cardLabel}>Average readiness by month</Mono>
                <Trend points={months} />
                <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>One point per month. Readiness is a rating against best practice, not measured results.</span>
              </Card>
            )}
            {h.averageN >= 3 && (
              <Card style={{ padding: 18, gap: 12 }}>
                <Mono className={s.cardLabel}>Readiness distribution ({h.averageN} creatives scored under method v{primaryAvg?.method ?? ""})</Mono>
                <div role="img" aria-label={`Readiness distribution: ${dist.map((d) => `${d.label} ${d.count}`).join(", ")}`} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {dist.map((d) => (
                    <div key={d.label} style={{ display: "grid", gridTemplateColumns: "92px 1fr 28px", gap: 10, alignItems: "center", fontSize: 13 }}>
                      <span style={{ color: "var(--ws-ink-60)" }}>{d.label}</span>
                      <span style={{ height: 10, borderRadius: 5, background: "var(--ws-surface-header)", overflow: "hidden" }}>
                        <span style={{ display: "block", height: "100%", width: `${(d.count / distMax) * 100}%`, background: "var(--ws-accent)" }} />
                      </span>
                      <b className={s.tabular}>{d.count}</b>
                    </div>
                  ))}
                </div>
              </Card>
            )}
            {weaknesses.length > 1 && (
              <Card style={{ padding: 18, gap: 10 }}>
                <Mono className={s.cardLabel}>Other recurring weaknesses</Mono>
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                  {weaknesses.slice(1).map((w) => (
                    <li key={w.name} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14 }}>
                      <Link href={`/signal?issue=${encodeURIComponent(w.name)}`} style={{ fontWeight: 600 }}>
                        {w.label}
                      </Link>
                      <span style={{ color: "var(--ws-ink-60)", whiteSpace: "nowrap" }}>
                        {w.weak} of {w.applicable}
                      </span>
                    </li>
                  ))}
                </ul>
                <span style={{ fontSize: 12, color: "var(--ws-ink-60)" }}>Creatives where the check is weak, out of those it was assessed on.</span>
              </Card>
            )}
            {rev && (
              <Card style={{ padding: 18, gap: 8 }}>
                <Mono className={s.cardLabel}>Original against revision</Mono>
                <span style={{ fontSize: 28, fontWeight: 800 }}>
                  {rev.meanDelta >= 0 ? "+" : ""}
                  {rev.meanDelta}
                </span>
                <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
                  Average change across {rev.pairs} revision{rev.pairs === 1 ? "" : "s"}; {rev.improved} improved. Only revisions scored under the same method as their original are compared.{rev.pairs < 3 ? " Too few to call a pattern." : ""}
                </span>
              </Card>
            )}
          </section>
        )}
        {notYet.length > 0 && (
          <details style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
            <summary style={{ cursor: "pointer" }}>What appears here as you analyse more ({notYet.length})</summary>
            <ul style={{ margin: "8px 0 0", paddingLeft: 18, lineHeight: 1.6 }}>
              {notYet.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </details>
        )}

        <Card style={{ padding: 18, gap: 12 }}>
          <span style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <Mono className={s.cardLabel}>Needs attention · {needing.length}</Mono>
            {needing.length > attention.length && (
              <Link href="/signal?band=needs_revision&sort=lowest" style={{ fontSize: 13, fontWeight: 600, color: "var(--ws-accent-text)" }}>
                View all {needing.length}
              </Link>
            )}
          </span>
          {attention.length === 0 ? (
            <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>Nothing scores under 70 without being marked complete.</span>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
              {attention.map((a) => (
                <li key={a.id}>
                  <Link href={`/signal/report/${a.id}`} style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 14 }}>
                    <Thumb asset={a} frame={{ width: 56, height: 36, flex: "none", borderRadius: 6 }} />
                    <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{assetTitle(a)}</span>
                    <span style={{ color: "var(--ws-amber)", whiteSpace: "nowrap" }}>
                      {Math.round(a.score)} · {REVIEW_LABEL[normaliseStatus(a.reviewStatus)]}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </>
  );
}
