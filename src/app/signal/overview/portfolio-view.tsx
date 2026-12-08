import Link from "next/link";
import { AppMain, Button, PageHeader } from "@/components/app/ui";
import type { PortfolioData } from "@/lib/signal/portfolio-server";
import { QUIET_AFTER_DAYS, type AttentionItem, type Portfolio, type Range } from "@/lib/signal/portfolio";
import { SIGNAL_PLANS } from "@/components/site/signal-plans";
import { PLAN_LABEL } from "../report-branding";
import { ActivityChart } from "./activity-chart";
import { ClientTable } from "./client-table";
import { Mark } from "./mark";
import { RangeControl } from "./range-control";
import s from "./overview.module.css";

const fmt = (n: number) => n.toLocaleString("en-AU");
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

function ago(iso: string, now: number) {
  const days = Math.floor((now - new Date(iso).getTime()) / 86400000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 14 ? `${days} days ago` : fmtDate(iso);
}

function compare(value: number, previous: number, label: string) {
  if (value === previous) return `Same as the previous ${label}`;
  const d = value - previous;
  return (
    <>
      <span className={s.up}>
        {d > 0 ? "+" : "−"}
        {fmt(Math.abs(d))}
      </span>{" "}
      on the previous {label} ({fmt(previous)})
    </>
  );
}

function actionFor(i: AttentionItem) {
  if (i.kind === "not_started") return `/signal/analyze?client=${encodeURIComponent(i.clientId)}`;
  return `/signal?${new URLSearchParams(i.query).toString()}`;
}

function AttentionRow({ i }: { i: AttentionItem }) {
  return (
    <li className={s.attItem}>
      <Mark name={i.clientName} logoUrl={i.logoUrl} />
      <div className={s.attText}>
        <span className={s.attName}>{i.clientName}</span>
        <span className={s.attIssue}>{i.text}</span>
      </div>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 14 }}>
        {i.priority === "high" && (
          <span className={s.pri}>
            <span className={s.dot} aria-hidden="true" />
            High
          </span>
        )}
        {(i.kind === "revision" || i.kind === "review") && (
          <span className={s.count} aria-label={`${i.count} creatives`}>
            {i.count}
          </span>
        )}
      </span>
      <Link className={s.link} href={actionFor(i)}>
        {i.actionLabel} →
      </Link>
    </li>
  );
}

function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={`${s.panel} ${className ?? ""}`}>{children}</div>;
}

function Section({ title, note, id, children }: { title: string; note?: React.ReactNode; id?: string; children: React.ReactNode }) {
  return (
    <section className={s.section} id={id} aria-labelledby={id ? `${id}-h` : undefined}>
      <div className={s.sectionHead}>
        <h2 className={s.sectionTitle} id={id ? `${id}-h` : undefined}>
          {title}
        </h2>
        {note && <span className={s.sectionNote}>{note}</span>}
      </div>
      {children}
    </section>
  );
}

export type PortfolioViewProps = {
  orgName: string;
  data: PortfolioData;
  range: Range;
  now: Date;
  billingHref: string;
  canCreate: boolean;
  canAnalyse: boolean;
  // Range parameters in the address, kept when a summary figure jumps to the table.
  keep: URLSearchParams;
  // Server read and aggregation times, shown only when asked for (?debug=1): useful to measure, noise to everyone else.
  showTimings?: boolean;
};

// The whole page, from data already loaded: nothing here reads the database, so it renders the same from real or fixture data.
export function PortfolioView({ orgName, data, range, now, billingHref, canCreate, canAnalyse, keep, showTimings }: PortfolioViewProps) {
  const p: Portfolio = data.portfolio;
  const cap = data.capacity;
  const prevLabel = range.key === "custom" ? "period" : `${range.days} days`;
  const rangeShort = range.key === "custom" ? "Custom range" : `${range.days} days`;
  const nowMs = now.getTime();
  const lastDay = new Date(range.to.getTime() - 86400000);
  const toTable = (filter: string) => {
    const q = new URLSearchParams(keep);
    q.set("filter", filter);
    return `/signal/overview?${q.toString()}#clients`;
  };

  const plan = cap.allowance?.plan;
  const planName = plan ? PLAN_LABEL[plan as keyof typeof PLAN_LABEL] ?? plan : null;
  const planCard = planName ? SIGNAL_PLANS.find((c) => c.name === planName) : undefined;
  const maxAtt = 3;
  const shownAtt = p.attention.slice(0, maxAtt);
  // A longer list stops being an attention list and becomes a second table: show the most pressing dozen and point to the table.
  const restAtt = p.attention.slice(maxAtt, 12);
  const hiddenAtt = Math.max(0, p.attention.length - 12);
  const w = p.weaknesses;
  const ri = p.revisionInsight;
  const stepLabel = range.days <= 35 ? "day" : "week";
  const monthUsedTotal = cap.byClient.reduce((n, c) => n + c.used, 0);
  const usedMax = Math.max(1, ...cap.byClient.map((c) => c.used));

  return (
    <AppMain>
      <div className={s.page}>
        <PageHeader
          eyebrow={orgName}
          line1="Portfolio overview"
          sub="Monitor creative readiness, review activity and client workspaces across your organisation."
          actions={
            <div className={s.controls}>
              <RangeControl current={range.key} from={isoDay(range.from)} to={isoDay(lastDay)} maxDate={isoDay(now)} />
              {canCreate &&
                (cap.workspaces && !cap.workspaces.canAdd ? (
                  <Button variant="ghost" size="sm" href="mailto:hello@creos-labs.com?subject=More%20Signal%20workspaces">
                    Ask about more workspaces
                  </Button>
                ) : (
                  <Button variant="primary" size="sm" icon="plus" href="/signal/team#workspaces">
                    Create workspace
                  </Button>
                ))}
            </div>
          }
        />

        {/* ---- Executive summary ---- */}
        <Section title="Executive summary" note={`${range.label}${range.key === "custom" ? "" : ` · to ${fmtDate(lastDay.toISOString())}`} · “Now” figures are today’s position and do not change with the range`}>
          <div className={s.kpis}>
            <div className={s.kpi}>
              <span className={s.kpiLabel}>Active workspaces</span>
              <span className={s.kpiValue}>{fmt(p.kpis.activeWorkspaces.value)}</span>
              <span className={s.kpiCtx}>
                of {fmt(p.clients.length)} · analysed in this period. {compare(p.kpis.activeWorkspaces.value, p.kpis.activeWorkspaces.previous, prevLabel)}
              </span>
            </div>
            <div className={s.kpi}>
              <span className={s.kpiLabel}>Creatives analysed</span>
              <span className={s.kpiValue}>{fmt(p.kpis.analysed.value)}</span>
              <span className={s.kpiCtx}>{compare(p.kpis.analysed.value, p.kpis.analysed.previous, prevLabel)}</span>
            </div>
            <Link className={s.kpi} href={toTable("attention")} aria-label={`Creatives needing attention: ${p.kpis.needsAttention}. Show the workspaces`}>
              <span className={s.kpiLabel}>
                {p.kpis.needsAttention > 0 && <span className={s.dot} aria-hidden="true" />}Needs attention <span className={s.scopeTag}>Now</span>
              </span>
              <span className={s.kpiValue}>{fmt(p.kpis.needsAttention)}</span>
              <span className={s.kpiCtx}>of {fmt(p.kpis.totalAnalysed)} creatives · readiness under 70</span>
            </Link>
            <div className={s.kpi}>
              <span className={s.kpiLabel}>
                Tasks in progress <span className={s.scopeTag}>Now</span>
              </span>
              <span className={s.kpiValue}>{fmt(p.kpis.tasksInProgress)}</span>
              <span className={s.kpiCtx}>Revision tasks your team marked in progress</span>
            </div>
            <Link className={s.kpi} href={toTable("review")} aria-label={`Creatives awaiting review: ${p.kpis.awaitingReview}. Show the workspaces`}>
              <span className={s.kpiLabel}>
                Awaiting review <span className={s.scopeTag}>Now</span>
              </span>
              <span className={s.kpiValue}>{fmt(p.kpis.awaitingReview)}</span>
              <span className={s.kpiCtx}>Ready for human review</span>
            </Link>
            <div className={s.kpi}>
              <span className={s.kpiLabel}>Revisions analysed</span>
              <span className={s.kpiValue}>{fmt(p.kpis.revisions.value)}</span>
              <span className={s.kpiCtx}>{compare(p.kpis.revisions.value, p.kpis.revisions.previous, prevLabel)}</span>
            </div>
          </div>
        </Section>

        {/* ---- Attention ---- */}
        <Section title="Needs your attention" note={p.attention.length > 0 ? `${plural(p.attention.length, "item")} across ${plural(new Set(p.attention.map((i) => i.clientId)).size, "workspace")}` : undefined} id="attention">
          <Panel>
            {p.attention.length === 0 ? (
              <div className={s.upToDate}>{p.clients.length === 0 ? "There are no client workspaces yet. Create one to start tracking creative across your portfolio." : "Your portfolio is up to date."}</div>
            ) : (
              <>
                <ul className={s.attList}>
                  {shownAtt.map((i) => (
                    <AttentionRow key={`${i.clientId}:${i.kind}`} i={i} />
                  ))}
                </ul>
                {restAtt.length > 0 && (
                  <details>
                    <summary className={s.summary}>Show {restAtt.length} more</summary>
                    <ul className={s.attList} style={{ borderTop: "1px solid var(--ws-hairline)" }}>
                      {restAtt.map((i) => (
                        <AttentionRow key={`${i.clientId}:${i.kind}`} i={i} />
                      ))}
                    </ul>
                    {hiddenAtt > 0 && (
                      <div className={s.sectionNote} style={{ padding: "10px 16px", borderTop: "1px solid var(--ws-hairline)" }}>
                        {plural(hiddenAtt, "more item")} are less pressing. <Link className={s.link} href={toTable("attention")}>Filter the portfolio by needs attention →</Link>
                      </div>
                    )}
                  </details>
                )}
              </>
            )}
          </Panel>
        </Section>

        {/* ---- Client portfolio ---- */}
        <Section title="Client portfolio" note={`Columns without “Now” cover ${range.label.toLowerCase()}. “Inactive” means no activity for ${QUIET_AFTER_DAYS}+ days.`}>
          <ClientTable rows={p.clients} nowIso={now.toISOString()} rangeLabel={rangeShort} canAnalyse={canAnalyse} />
        </Section>

        {/* ---- Creative intelligence ---- */}
        <Section title="Creative intelligence" note="Counts of creatives, never failed checks. Readiness is not averaged across clients: their creative, placements and objectives differ.">
          <div className={s.twoCol}>
            <Panel>
              <div style={{ padding: "12px 16px 4px", display: "flex", flexDirection: "column", gap: 2 }}>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Recurring weaknesses</h3>
                <span className={s.sectionNote}>Creatives affected, out of those the check applied to in {range.label.toLowerCase()}. Select one to see where.</span>
              </div>
              {w.rows.length === 0 ? (
                <div className={s.empty} style={{ textAlign: "left", alignItems: "flex-start" }}>
                  {w.basis === 0 ? "No creative was analysed in this period." : "No weakness appears on more than one creative in this period."}
                </div>
              ) : (
                <div style={{ marginTop: 8 }}>
                  {w.rows.map((r) => {
                    const pct = Math.round((r.affected / r.applicable) * 100);
                    return (
                      <details key={r.name} className={s.weak}>
                        <summary className={s.weakSum}>
                          <span className={s.weakName}>{r.label}</span>
                          <span className={s.weakMeta}>
                            {r.affected} of {r.applicable} creatives · {plural(r.clients.length, "client")} · {pct}%
                          </span>
                          <span className={s.track} aria-hidden="true">
                            <span className={s.fill} style={{ display: "block", width: `${pct}%` }} />
                          </span>
                        </summary>
                        <div className={s.weakBody}>
                          <div>
                            <p className={s.sub}>By workspace</p>
                            <ul className={s.subList}>
                              {r.clients.map((c) => (
                                <li key={c.id} className={s.subRow}>
                                  <span style={{ fontWeight: 600 }}>{c.name}</span>
                                  <Link className={s.link} href={`/signal?${new URLSearchParams({ client: c.id, issue: r.name }).toString()}`}>
                                    {c.affected} of {c.applicable} · View creatives →
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <p className={s.sub}>Recent creatives affected</p>
                            <ul className={s.subList}>
                              {r.creatives.map((c) => (
                                <li key={c.id} className={s.subRow}>
                                  <Link className={s.link} href={`/signal/report/${c.id}?client=${encodeURIComponent(c.clientId)}`} style={{ textDecoration: "none", fontWeight: 500 }}>
                                    {c.title}
                                  </Link>
                                  <span className={s.muted}>{p.clients.find((x) => x.id === c.clientId)?.name}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </details>
                    );
                  })}
                </div>
              )}
              <div className={s.sectionNote} style={{ padding: "10px 16px 14px" }}>
                Based on the {fmt(w.basis)} most recent creative{w.basis === 1 ? "" : "s"} analysed in the period
                {w.earlierMethod > 0 ? `, ${fmt(w.earlierMethod)} of them under an earlier scoring method (criteria are matched by name)` : ""}. Technical requirements are not counted as weaknesses.
              </div>
            </Panel>

            <div style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}>
              <Panel>
                <div style={{ padding: "12px 16px 0", display: "flex", flexDirection: "column", gap: 2 }}>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Creative activity</h3>
                  <span className={s.sectionNote}>
                    Per {stepLabel}, {range.label.toLowerCase()}. UTC days.
                  </span>
                </div>
                <ActivityChart series={p.series} stepLabel={stepLabel} truthNote="A dashed mark means nothing was on record for that period (before the first analysis, or before review decisions were recorded). A flat line is a real zero." />
              </Panel>

              <Panel>
                <div style={{ padding: "12px 16px 8px", display: "flex", flexDirection: "column", gap: 2 }}>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Revision effectiveness</h3>
                  <span className={s.sectionNote}>Original against revision, for pairs scored by the same method, objective and placements.</span>
                </div>
                {ri.pairs === 0 ? (
                  <div className={s.empty} style={{ textAlign: "left", alignItems: "flex-start", paddingTop: 4 }}>
                    <span>Revision insights will appear once revised creatives have been assessed against their original versions.</span>
                    {ri.excluded > 0 && <span className={s.sectionNote}>{plural(ri.excluded, "revision")} in this period could not be compared (a different method, objective or placement, or an original that is no longer available).</span>}
                  </div>
                ) : (
                  <>
                    <div className={s.revGrid} style={{ borderTop: "1px solid var(--ws-hairline)" }}>
                      <div className={s.revCell}>
                        <span className={s.kpiLabel}>Comparable pairs</span>
                        <span className={s.kpiValue}>{ri.pairs}</span>
                        <span className={s.kpiCtx}>
                          {ri.improved} improved · {ri.unchanged} unchanged · {ri.declined} lower
                        </span>
                      </div>
                      <div className={s.revCell}>
                        <span className={s.kpiLabel}>Median readiness</span>
                        <span className={s.kpiValue}>
                          {ri.medianOriginal} → {ri.medianRevised}
                        </span>
                        <span className={s.kpiCtx}>
                          Median change {ri.medianChange !== null && ri.medianChange > 0 ? "+" : ""}
                          {ri.medianChange} points
                        </span>
                      </div>
                      <div className={s.revCell}>
                        <span className={s.kpiLabel}>Weaknesses</span>
                        <span className={s.kpiValue}>{ri.resolved}</span>
                        <span className={s.kpiCtx}>
                          resolved · {ri.persistent} persistent · {ri.introduced} new
                        </span>
                      </div>
                    </div>
                    <div className={s.sectionNote} style={{ padding: "10px 16px 14px" }}>
                      Readiness is a rating against best practice. A higher score is not a measured change in results.
                      {ri.excluded > 0 ? ` ${plural(ri.excluded, "revision")} not compared (different method, objective or placement).` : ""}
                    </div>
                  </>
                )}
              </Panel>
            </div>
          </div>
        </Section>

        {/* ---- Activity and capacity ---- */}
        <div className={s.twoCol}>
          <Section title="Recent activity" note={range.label}>
            <Panel>
              {p.feed.length === 0 ? (
                <div className={s.empty} style={{ textAlign: "left", alignItems: "flex-start" }}>
                  No activity in this period.
                </div>
              ) : (
                <ul className={s.feed}>
                  {p.feed.slice(0, 8).map((e) => (
                    <li key={e.id} className={s.feedItem}>
                      <span className={s.feedText}>
                        {e.clientId ? (
                          <Link className={s.link} style={{ textDecoration: "none", fontWeight: 500 }} href={e.assetId ? `/signal/report/${e.assetId}?client=${encodeURIComponent(e.clientId)}` : `/signal?client=${encodeURIComponent(e.clientId)}`}>
                            {e.text}
                          </Link>
                        ) : (
                          e.text
                        )}
                      </span>
                      <span className={s.feedMeta}>{ago(e.at, nowMs)}</span>
                      <span className={s.feedMeta} style={{ gridColumn: "1 / -1" }}>
                        {[e.clientName, e.actor].filter(Boolean).join(" · ")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </Section>

          <Section title="Subscription and capacity">
            <Panel className={s.panelPad}>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
                  <span style={{ fontSize: 15, fontWeight: 700 }}>
                    {planName ?? "Plan unavailable"}
                    {planCard ? <span style={{ fontWeight: 500, color: "var(--ws-ink-60)" }}> · A${planCard.price}/month</span> : null}
                  </span>
                  <a className={s.link} href={billingHref}>
                    Plan and billing →
                  </a>
                </div>
                {cap.workspaces && (
                  <div className={s.capRow}>
                    <span>Workspaces</span>
                    <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{cap.workspaces.limit === null ? `${cap.workspaces.used} · no cap` : `${cap.workspaces.used} of ${cap.workspaces.limit}`}</span>
                  </div>
                )}
                {cap.allowance ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <div className={s.capRow}>
                      <span>Analyses this month</span>
                      <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{cap.allowance.unlimited ? fmt(cap.allowance.used) : `${fmt(cap.allowance.used)} of ${fmt(cap.allowance.limit)}`}</span>
                    </div>
                    {!cap.allowance.unlimited && (
                      <div className={s.meter} role="progressbar" aria-label="Analyses used this month" aria-valuemin={0} aria-valuemax={cap.allowance.limit} aria-valuenow={cap.allowance.used}>
                        <div className={s.meterFill} data-state={cap.allowance.used >= cap.allowance.limit ? "exhausted" : cap.allowance.used / cap.allowance.limit >= 0.8 ? "warning" : "ok"} style={{ width: `${Math.min(100, (cap.allowance.used / Math.max(1, cap.allowance.limit)) * 100)}%` }} />
                      </div>
                    )}
                    <span className={s.sectionNote}>
                      {cap.allowance.unlimited ? "No monthly cap." : `${fmt(cap.allowance.remaining)} left`} · resets {fmtDate(cap.allowance.resetsOn)}. The allowance is shared across every workspace, not split between them.
                    </span>
                  </div>
                ) : (
                  <span className={s.sectionNote}>Usage could not be read right now.</span>
                )}
                {cap.byClient.length > 0 && (
                  <div>
                    <p className={s.sub}>Used this month, by workspace</p>
                    <ul className={s.subList} style={{ gap: 7 }}>
                      {cap.byClient.slice(0, 6).map((c) => (
                        <li key={c.clientId ?? "none"} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: "2px 10px", fontSize: 13 }}>
                          <span style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{c.name}</span>
                          <span style={{ fontVariantNumeric: "tabular-nums" }}>{fmt(c.used)}</span>
                          <span className={s.meter} style={{ gridColumn: "1 / -1", height: 4 }} aria-hidden="true">
                            <span className={s.meterFill} style={{ display: "block", width: `${(c.used / usedMax) * 100}%` }} />
                          </span>
                        </li>
                      ))}
                    </ul>
                    {cap.byClient.length > 6 && <span className={s.sectionNote}>and {cap.byClient.length - 6} more</span>}
                    {cap.allowance && monthUsedTotal !== cap.allowance.used && <span className={s.sectionNote}> The workspace figures are counted separately from the allowance total above.</span>}
                  </div>
                )}
              </div>
            </Panel>
          </Section>
        </div>

        <span className={s.sectionNote} style={{ maxWidth: 780 }}>
          Definitions: needs attention counts creatives (not failed checks) whose readiness is under 70, and matches the library filter it links to. Tasks in progress counts only revision tasks a
          person has marked in progress; tasks nobody has marked are not stored and so are not counted.
          {data.truncated ? ` Showing the most recent ${fmt(5000)} analyses.` : ""}{showTimings ? ` Read ${data.timings.read} ms · aggregated ${data.timings.aggregate} ms.` : ""}
        </span>
      </div>
    </AppMain>
  );
}
