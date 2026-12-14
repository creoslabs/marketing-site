import Link from "next/link";
import type { ReactNode } from "react";
import { RANGES, eventLabel, isTelemetry, weightedLatency, type Dashboard, type Range } from "@/lib/analytics-dashboard";
import { ChartCard } from "./chart-card";
import { COLORS, ColumnChart, DataTable, Legend, LineChart, RankedBars, StackedColumnChart, dayLabel, fmtCompact, fmtInt, fmtUsd } from "./charts";
import { InfoTip } from "./info-tip";
import styles from "./dashboard.module.css";

// Display only: takes the loaded numbers and the organisation names (resolved on the server, because PostHog only
// holds anonymised ids) and draws them. No fetching here, so it can be checked with sample data.

const nowMs = () => Date.now(); // module level so rendering stays pure

export function ago(iso: string): string {
  const mins = Math.max(0, Math.round((nowMs() - new Date(iso).getTime()) / 60_000));
  return mins < 1 ? "just now" : mins === 1 ? "1 minute ago" : `${mins} minutes ago`;
}

// PostHog sends UTC times, with or without a zone marker.
export function when(s: string | null): string {
  if (!s) return "—";
  const d = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? s : `${s.replace(" ", "T")}Z`);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function Failed({ error, retry }: { error: string; retry?: string }) {
  return (
    <p role="status" className={styles.notice}>
      This section couldn’t load. {error}{" "}
      {retry && (
        <Link href={retry} className={styles.linkBtn}>
          Try again
        </Link>
      )}
    </p>
  );
}

export function Section({ id, title, lead, children }: { id: string; title: string; lead?: string; children: ReactNode }) {
  return (
    <section id={id} className={styles.section} aria-labelledby={`${id}-h`}>
      <div className={styles.sectionHead}>
        <h2 id={`${id}-h`}>{title}</h2>
        {lead && <p>{lead}</p>}
      </div>
      {children}
    </section>
  );
}

export function Kpi({ label, info, scope, span = false, children }: { label: string; info?: string; scope: string; span?: boolean; children: ReactNode }) {
  return (
    <div className={`${styles.kpi} ${span ? styles.kpiSpan : ""}`}>
      <span className={styles.kpiLabel}>
        {label}
        {info && <InfoTip label={`About ${label}`}>{info}</InfoTip>}
      </span>
      {children}
      <span className={styles.scope}>{scope}</span>
    </div>
  );
}

export function Figs({ items }: { items: { label: string; value: string }[] }) {
  return (
    <div className={styles.figs}>
      {items.map((f) => (
        <div key={f.label} className={styles.fig}>
          <span className={styles.figValue}>{f.value}</span>
          <span className={styles.figLabel}>{f.label}</span>
        </div>
      ))}
    </div>
  );
}

export function FailedCard({ error, retry }: { error: string; retry: string }) {
  return (
    <section className={styles.card}>
      <Failed error={error} retry={retry} />
    </section>
  );
}

export function RangeLinks({ days, base }: { days: Range; base: string }) {
  return (
    <nav className={styles.seg} aria-label="Date range">
      {RANGES.map((r) => (
        <Link key={r} href={`${base}?range=${r}`} className={styles.segBtn} aria-current={r === days ? "page" : undefined}>
          {r} days
        </Link>
      ))}
    </nav>
  );
}

export function SetupNotice({ status }: { status?: { key: "set" | "missing"; projectId: "ok" | "missing" | "not a number" } }) {
  return (
    <section className={styles.card} aria-label="Connect PostHog for reading">
      <h2 className={styles.cardTitle}>Connect PostHog for reading</h2>
      <p className={styles.notice}>This dashboard reads from PostHog. Sending events only needs the public project token, which is already set. Reading needs two more settings in Vercel, then a redeploy:</p>
      {status && (
        <p role="status" className={styles.notice}>
          <strong>What this server sees right now:</strong> API key {status.key === "set" ? "is set" : "is missing"}; project id {status.projectId === "ok" ? "looks right" : status.projectId === "missing" ? "is missing" : "is set but isn’t a plain number (use just the digits)"}. If both look right, the setting is probably on Preview only, or this deployment was built before it was added.
        </p>
      )}
      <ol className={styles.notice} style={{ paddingLeft: 22, display: "flex", flexDirection: "column", gap: 6, listStyle: "decimal" }}>
        <li>
          <code>POSTHOG_PERSONAL_API_KEY</code>: a personal API key created in PostHog (account settings, Personal API keys) with the <strong>query:read</strong> scope only, limited to this project. Store it as a <strong>Secret</strong>, never with a <code>NEXT_PUBLIC_</code> name.
        </li>
        <li>
          <code>POSTHOG_PROJECT_ID</code>: the number in your PostHog project’s address, after <code>/project/</code>.
        </li>
        <li>
          Optional: <code>POSTHOG_APP_HOST</code>, only if your project isn’t on the US or EU cloud.
        </li>
      </ol>
    </section>
  );
}

export type OrgNames = Record<string, string>;
export const orgName = (names: OrgNames, id: string) => names[id] ?? `Unmatched · ${id.slice(0, 6)}`;

export function DashboardView({ data, orgNames, days, base }: { data: Dashboard; orgNames: OrgNames; days: Range; base: string }) {
  const a = data.analyses;
  const finished = a.ok ? a.data.completed + a.data.failed : 0;
  const failRate = a.ok && finished > 0 ? Math.round((a.data.failed / finished) * 100) : null;
  const refresh = `${base}?range=${days}&fresh=1`;
  const latency = data.models.ok ? weightedLatency(data.models.data) : null;
  const tracking = data.trackingStart ? new Date(`${data.trackingStart}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : null;
  const hasGap = (s: { status: string }[]) => s.some((x) => x.status === "unavailable");
  const legendFor = (gap: boolean, extra: { label: string; color: string; symbol?: string }[] = []) => (
    <Legend items={[...extra, { label: "Today, so far", color: COLORS.primary, faded: true }, ...(gap ? [{ label: "No data yet (before tracking began)", color: "var(--ws-hairline-strong)" }] : [])]} />
  );

  return (
    <div className={styles.page}>
      {/* ---- toolbar: range, jump links, freshness ---- */}
      <div className={styles.toolbar} role="region" aria-label="Dashboard controls">
        <div className={styles.toolbarGroup}>
          <RangeLinks days={days} base={base} />
          <nav className={styles.jump} aria-label="Sections">
            <a href="#overview">Overview</a>
            <a href="#activity">Activity</a>
            <a href="#adoption">Features</a>
            <a href="#ai">AI processing</a>
            <a href="#details">Details</a>
          </nav>
        </div>
        <div className={styles.toolbarGroup}>
          <span className={styles.muted}>
            Updated {ago(data.dataAt)}
            <InfoTip inline label="About data freshness">Results are kept for up to 5 minutes. Refresh fetches new numbers from PostHog straight away.</InfoTip>
          </span>
          <Link href={refresh} className={styles.linkBtn}>
            Refresh now
          </Link>
        </div>
      </div>

      {/* ---- 1. overview ---- */}
      <Section id="overview" title="Overview" lead={`Charts and totals follow the selected range (${days} days). User and organisation activity uses fixed rolling windows.${tracking ? ` Tracking began on ${tracking}; earlier days show “no data”, not zero.` : ""}`}>
        <div className={styles.kpis}>
          <Kpi span label="Unique active users" info="People with at least one page view in each window. Operator accounts and development builds are excluded. Someone who never opens a page isn’t counted." scope="Rolling windows · ignore the date range">
            {data.active.ok ? (
              <Figs items={[{ label: "24 hours", value: fmtInt(data.active.data.day) }, { label: "7 days", value: fmtInt(data.active.data.week) }, { label: "30 days", value: fmtInt(data.active.data.month) }]} />
            ) : (
              <Failed error={data.active.error} retry={refresh} />
            )}
          </Kpi>
          <Kpi span label="Active organisations" info="Organisations with at least one page view from a tagged person in each window. Activity that can’t be tied to an organisation (for example, before sign-in) isn’t counted here." scope="Rolling windows · ignore the date range">
            {data.activeOrgs.ok ? <Figs items={[{ label: "7 days", value: fmtInt(data.activeOrgs.data.week) }, { label: "30 days", value: fmtInt(data.activeOrgs.data.month) }]} /> : <Failed error={data.activeOrgs.error} retry={refresh} />}
          </Kpi>
          <Kpi label="Analyses completed" scope={`Last ${days} days`}>
            {a.ok ? (
              <>
                <span className={styles.kpiValue}>{fmtInt(a.data.completed)}</span>
                <span className={styles.muted}>{fmtInt(a.data.started)} started</span>
              </>
            ) : (
              <Failed error={a.error} retry={refresh} />
            )}
          </Kpi>
          <Kpi label="Analysis failure rate" info="Failed analyses as a share of finished ones (completed plus failed) in the selected range. Analyses still running aren’t in either count." scope={`Last ${days} days`}>
            {a.ok ? (
              <>
                <span className={`${styles.kpiValue} ${failRate === null ? styles.kpiValueMuted : ""}`}>{failRate === null ? "—" : `${failRate}%`}</span>
                <span className={styles.muted}>
                  {failRate === null ? (
                    "No finished analyses yet"
                  ) : (
                    <>
                      {a.data.failed > 0 && (
                        <span aria-hidden="true" style={{ color: COLORS.failure }}>
                          ▲{" "}
                        </span>
                      )}
                      {fmtInt(a.data.failed)} of {fmtInt(finished)} finished {finished === 1 ? "analysis" : "analyses"} failed
                    </>
                  )}
                </span>
              </>
            ) : (
              <Failed error={a.error} retry={refresh} />
            )}
          </Kpi>
          <Kpi span label="AI processing cost" info="The cost PostHog reports for each Claude call, in US dollars. Unlike the customer figures here, it includes calls made by operator accounts, so your own testing is counted." scope={`Last ${days} days · US dollars (USD)`}>
            {data.ai.ok ? (
              <>
                <span className={styles.kpiValue}>{fmtUsd(data.ai.data.cost)}</span>
                <span className={styles.muted}>
                  {fmtInt(data.ai.data.calls)} model {data.ai.data.calls === 1 ? "call" : "calls"} · includes operator testing
                </span>
              </>
            ) : (
              <Failed error={data.ai.error} retry={refresh} />
            )}
          </Kpi>
        </div>
      </Section>

      {/* ---- 2. user and organisation activity ---- */}
      <Section id="activity" title="User and organisation activity" lead="Who is using Signal, how often, and how much they analyse.">
        <div className={styles.cols2}>
          {data.dailyPeople.ok ? (
            <ChartCard
              title="People active each day"
              info="Distinct people with at least one page view that day."
              legend={legendFor(hasGap(data.dailyPeople.data))}
              chart={<LineChart name={`People active each day over the last ${days} days`} data={data.dailyPeople.data.map((x) => ({ label: dayLabel(x.day), value: x.value, status: x.status }))} />}
              table={<DataTable columns={["Day", "People"]} rows={data.dailyPeople.data.map((x) => [dayLabel(x.day), x.status === "unavailable" ? "No data" : fmtInt(x.value)])} />}
            />
          ) : (
            <FailedCard error={data.dailyPeople.error} retry={refresh} />
          )}
          {a.ok ? (
            <ChartCard
              title="Analyses per day"
              info="Completed and failed analyses each day, from the server’s own records. Analyses still running aren’t shown."
              legend={legendFor(hasGap(a.data.series), [{ label: "Completed", color: COLORS.primary }, { label: "Failed", color: COLORS.failure, symbol: "▲" }])}
              chart={<StackedColumnChart aName="Completed" bName="Failed" name={`Analyses completed and failed each day over the last ${days} days`} data={a.data.series.map((x) => ({ label: dayLabel(x.day), a: x.completed, b: x.failed, status: x.status }))} />}
              table={<DataTable columns={["Day", "Completed", "Failed"]} rows={a.data.series.map((x) => (x.status === "unavailable" ? [dayLabel(x.day), "No data", "No data"] : [dayLabel(x.day), fmtInt(x.completed), fmtInt(x.failed)]))} />}
            />
          ) : (
            <FailedCard error={a.error} retry={refresh} />
          )}
        </div>

        {data.topOrgs.ok ? (
          data.topOrgs.data.length === 0 ? (
            <section className={styles.card}>
              <h3 className={styles.cardTitle}>Organisation activity</h3>
              <p className={styles.notice}>No events are tagged with an organisation in this period yet.</p>
            </section>
          ) : (
            <ChartCard
              title="Organisation activity"
              info={`Ranked by tracked events in the last ${days} days. Names come from your own database; PostHog only holds anonymised ids. Events that can’t be tied to an organisation are left out, so these rows can add up to less than the totals above.`}
              defaultView="table"
              chart={<RankedBars name="Organisations ranked by events" format={fmtCompact} rows={data.topOrgs.data.map((r) => ({ label: orgName(orgNames, r.id), value: r.events, note: `${fmtInt(r.analyses)} ${r.analyses === 1 ? "analysis" : "analyses"} · ${fmtInt(r.people)} ${r.people === 1 ? "person" : "people"}` }))} />}
              table={
                <DataTable
                  columns={["Organisation", "Active people", "Analyses", "Events", "Most used", "Last activity"]}
                  align={["left", "right", "right", "right", "left", "right"]}
                  rows={data.topOrgs.data.map((r) => [orgName(orgNames, r.id), fmtInt(r.people), fmtInt(r.analyses), fmtInt(r.events), r.features.length ? r.features.map((f) => `${f.label} (${fmtInt(f.count)})`).join(", ") : "—", when(r.lastSeen)])}
                />
              }
              note="Active people are counted per organisation, so someone in two organisations appears in both."
            />
          )
        ) : (
          <FailedCard error={data.topOrgs.error} retry={refresh} />
        )}
      </Section>

      {/* ---- 3. feature adoption ---- */}
      <Section id="adoption" title="Feature adoption" lead={`What people actually do in the product, for the last ${days} days. Each row is counted on its own: these are unique people and total events per feature, not steps in a conversion funnel.`}>
        {data.adoption.ok ? (
          (() => {
            const rows = data.adoption.data;
            const used = rows.filter((r) => r.events > 0).sort((x, y) => y.events - x.events);
            const areas = [...new Set(rows.map((r) => r.area))];
            return (
              <ChartCard
                title="Feature usage"
                info="Zero means the feature was available and nobody used it in this period, not that it’s missing."
                defaultView={used.length > 0 ? "chart" : "table"}
                chart={used.length > 0 ? <RankedBars name="Features by number of events" format={fmtCompact} rows={used.map((r) => ({ label: r.label, value: r.events, note: `${fmtInt(r.people)} ${r.people === 1 ? "person" : "people"}` }))} /> : undefined}
                table={
                  <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Feature usage table">
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th scope="col">Feature</th>
                          <th scope="col" className={styles.num}>
                            People
                          </th>
                          <th scope="col" className={styles.num}>
                            Events
                          </th>
                        </tr>
                      </thead>
                      {areas.map((area) => (
                        <tbody key={area}>
                          <tr className={styles.groupRow}>
                            <th scope="colgroup" colSpan={3}>
                              {area}
                            </th>
                          </tr>
                          {rows
                            .filter((r) => r.area === area)
                            .map((r) => (
                              <tr key={r.event}>
                                <th scope="row">{r.label}</th>
                                <td className={styles.num}>{fmtInt(r.people)}</td>
                                <td className={styles.num}>{fmtInt(r.events)}</td>
                              </tr>
                            ))}
                        </tbody>
                      ))}
                    </table>
                  </div>
                }
              />
            );
          })()
        ) : (
          <FailedCard error={data.adoption.error} retry={refresh} />
        )}
      </Section>

      {/* ---- 4. AI processing efficiency ---- */}
      <Section id="ai" title="AI processing efficiency" lead="What Claude processing costs and how quickly it responds. All money is in US dollars (USD) and includes calls made by operator accounts, so your own testing is counted.">
        <div className={`${styles.kpis} ${styles.kpisDense}`}>
          {data.ai.ok ? (
            <>
              <Kpi label="Total AI processing cost" scope={`Last ${days} days · USD`}>
                <span className={styles.kpiValue}>{fmtUsd(data.ai.data.cost)}</span>
              </Kpi>
              <Kpi label="Model calls" scope={`Last ${days} days`}>
                <span className={styles.kpiValue}>{fmtInt(data.ai.data.calls)}</span>
              </Kpi>
              <Kpi label="Average latency" info="Average time a model call took, across all models, with each model counted by how many calls it handled." scope={`Last ${days} days`}>
                <span className={`${styles.kpiValue} ${latency === null ? styles.kpiValueMuted : ""}`}>{latency === null ? "—" : `${latency.toFixed(1)} s`}</span>
              </Kpi>
              <Kpi label="Input tokens" scope={`Last ${days} days`}>
                <span className={styles.kpiValue}>{fmtCompact(data.ai.data.tokensIn)}</span>
              </Kpi>
              <Kpi label="Output tokens" scope={`Last ${days} days`}>
                <span className={styles.kpiValue}>{fmtCompact(data.ai.data.tokensOut)}</span>
              </Kpi>
            </>
          ) : (
            <FailedCard error={data.ai.error} retry={refresh} />
          )}
          <div className={`${styles.kpi} ${styles.reserved}`}>
            <span className={styles.kpiLabel}>
              Cost and tokens per analysis
              <InfoTip label="Why this isn’t shown yet">AI cost includes operator testing, but customer analyses exclude it, so dividing one by the other would overstate the cost per customer analysis. It will be shown once cost is recorded against each analysis.</InfoTip>
            </span>
            <span className={`${styles.kpiValue} ${styles.kpiValueMuted}`}>—</span>
            <span className={styles.scope}>Not available yet</span>
          </div>
        </div>
        <div className={styles.cols2}>
          {data.ai.ok && (
            <ChartCard
              title="AI processing cost each day (USD)"
              legend={legendFor(hasGap(data.ai.data.series))}
              chart={<ColumnChart usd integer={false} format={fmtUsd} name={`AI processing cost each day over the last ${days} days, in US dollars`} data={data.ai.data.series.map((x) => ({ label: dayLabel(x.day), value: x.value, status: x.status }))} />}
              table={<DataTable columns={["Day", "Cost (USD)"]} rows={data.ai.data.series.map((x) => [dayLabel(x.day), x.status === "unavailable" ? "No data" : fmtUsd(x.value)])} />}
            />
          )}
          {data.models.ok ? (
            <ChartCard
              title="Cost by model"
              tableOnly
              table={data.models.data.length === 0 ? <p className={styles.notice}>No model calls in this period.</p> : <DataTable columns={["Model", "Calls", "Cost (USD)", "Average latency"]} rows={data.models.data.map((r) => [r.model, fmtInt(r.calls), fmtUsd(r.cost), `${r.latencySeconds.toFixed(1)} s`])} />}
            />
          ) : (
            <FailedCard error={data.models.error} retry={refresh} />
          )}
        </div>
      </Section>

      {/* ---- 5. detail ---- */}
      <Section id="details" title="Detailed analytics and event data" lead="The full event list and how each number is counted.">
        <details className={styles.details}>
          <summary className={styles.summary}>All tracked events</summary>
          <div className={styles.detailsBody}>
            {data.events.ok ? (
              <>
                <p className={styles.muted} style={{ margin: 0 }}>
                  Every event recorded in the last {days} days, most frequent first. Page-leave, performance and identity events are left out. The original event name is shown beneath each label.
                </p>
                <h3 className={styles.cardTitle}>Product activity</h3>
                <DataTable
                  columns={["Event", "Count"]}
                  rows={data.events.data
                    .filter((e) => !isTelemetry(e.event))
                    .map((e) => [
                      <span key={e.event}>
                        {eventLabel(e.event)}
                        <span className={styles.sub}>{e.event}</span>
                      </span>,
                      fmtInt(e.events),
                    ])}
                />
                <h3 className={styles.cardTitle}>Technical telemetry</h3>
                <DataTable
                  columns={["Event", "Count"]}
                  rows={data.events.data
                    .filter((e) => isTelemetry(e.event))
                    .map((e) => [
                      <span key={e.event}>
                        {eventLabel(e.event)}
                        <span className={styles.sub}>{e.event}</span>
                      </span>,
                      fmtInt(e.events),
                    ])}
                />
              </>
            ) : (
              <Failed error={data.events.error} retry={refresh} />
            )}
          </div>
        </details>

        <details className={styles.details}>
          <summary className={styles.summary}>How these numbers are counted</summary>
          <div className={styles.detailsBody}>
            <dl className={styles.defs}>
              <div>
                <dt>Active users and organisations</dt>
                <dd>Counted from page views, in rolling windows (24 hours, 7 days, 30 days) that ignore the date range. The 24-hour figure is the last 24 hours, not the calendar day, so it can differ from the newest bar in the daily chart.</dd>
              </div>
              <div>
                <dt>Daily charts and the date range</dt>
                <dd>Days are PostHog’s project days. The newest day is still in progress and is drawn lighter. Days before tracking began are shown as “no data” rather than zero.</dd>
              </div>
              <div>
                <dt>Analyses and the failure rate</dt>
                <dd>Counted from the server’s own analysis events. Failure rate is failed divided by completed plus failed. An analysis that has started but not finished is in neither number, so “started” can exceed completed plus failed.</dd>
              </div>
              <div>
                <dt>Organisation breakdown</dt>
                <dd>Only events tagged with an organisation are included. Visitors before sign-in, and the first page view of a person’s very first visit, carry no organisation, so organisation rows can add up to less than the overall totals. A person who belongs to two organisations is counted in each.</dd>
              </div>
              <div>
                <dt>Customer analytics and AI cost</dt>
                <dd>Operator accounts and development builds are left out of browser and server activity, but their Claude calls are included in AI cost. That is why cost per analysis isn’t shown yet.</dd>
              </div>
              <div>
                <dt>Freshness</dt>
                <dd>Each result is kept for up to 5 minutes. “Updated” shows the age of the oldest number on the page.</dd>
              </div>
            </dl>
          </div>
        </details>
      </Section>
    </div>
  );
}
