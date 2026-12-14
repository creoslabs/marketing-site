import Link from "next/link";
import type { Range } from "@/lib/analytics-dashboard";
import { taskLatency, type OutlierDashboard, type WorkDay } from "@/lib/analytics-outlier";
import { ChartCard } from "./chart-card";
import { COLORS, ColumnChart, DataTable, Legend, LineChart, RankedBars, StackedColumnChart, dayLabel, fmtCompact, fmtInt, fmtUsd } from "./charts";
import { Failed, FailedCard, Figs, Kpi, RangeLinks, Section, ago, orgName, when, type OrgNames } from "./dashboard-view";
import { InfoTip } from "./info-tip";
import styles from "./dashboard.module.css";

// Outlier's dashboard: the same building blocks as Signal's, fed by Outlier's own page views, events and Claude calls.
// Display only, like DashboardView, so the fixture can draw it on sample numbers.

export function OutlierDashboardView({ data, orgNames, days, base }: { data: OutlierDashboard; orgNames: OrgNames; days: Range; base: string }) {
  const refresh = `${base}?range=${days}&fresh=1`;
  const latency = data.aiTasks.ok ? taskLatency(data.aiTasks.data) : null;
  const tracking = data.trackingStart ? new Date(`${data.trackingStart}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : null;
  const hasGap = (s: { status: string }[]) => s.some((x) => x.status === "unavailable");
  const legendFor = (gap: boolean, extra: { label: string; color: string; symbol?: string }[] = []) => (
    <Legend items={[...extra, { label: "Today, so far", color: COLORS.primary, faded: true }, ...(gap ? [{ label: "No data yet (before tracking began)", color: "var(--ws-hairline-strong)" }] : [])]} />
  );
  const rate = (failed: number, completed: number) => (failed + completed > 0 ? Math.round((failed / (failed + completed)) * 100) : null);
  const workCard = (title: string, info: string, noun: string, series: WorkDay[]) => (
    <ChartCard
      title={title}
      info={info}
      legend={legendFor(hasGap(series), [{ label: "Completed", color: COLORS.primary }, { label: "Failed", color: COLORS.failure, symbol: "▲" }])}
      chart={<StackedColumnChart aName="Completed" bName="Failed" name={`${noun} completed and failed each day over the last ${days} days`} data={series.map((x) => ({ label: dayLabel(x.day), a: x.completed, b: x.failed, status: x.status }))} />}
      table={<DataTable columns={["Day", "Completed", "Failed"]} rows={series.map((x) => (x.status === "unavailable" ? [dayLabel(x.day), "No data", "No data"] : [dayLabel(x.day), fmtInt(x.completed), fmtInt(x.failed)]))} />}
    />
  );
  const failureKpi = (label: string, info: string, failed: number, completed: number, noun: string) => {
    const r = rate(failed, completed);
    return (
      <Kpi label={label} info={info} scope={`Last ${days} days`}>
        <span className={`${styles.kpiValue} ${r === null ? styles.kpiValueMuted : ""}`}>{r === null ? "—" : `${r}%`}</span>
        <span className={styles.muted}>
          {r === null ? (
            `No finished ${noun} yet`
          ) : (
            <>
              {failed > 0 && (
                <span aria-hidden="true" style={{ color: COLORS.failure }}>
                  ▲{" "}
                </span>
              )}
              {fmtInt(failed)} of {fmtInt(failed + completed)} failed
            </>
          )}
        </span>
      </Kpi>
    );
  };
  const action = (key: string) => (data.actions.ok ? data.actions.data.find((r) => r.action === key) : undefined);
  const creators = action("creator_added");
  const scripts = action("repurpose_script_generated");

  return (
    <div className={styles.page}>
      {/* ---- toolbar: range, jump links, freshness ---- */}
      <div className={styles.toolbar} role="region" aria-label="Dashboard controls">
        <div className={styles.toolbarGroup}>
          <RangeLinks days={days} base={base} />
          <nav className={styles.jump} aria-label="Sections">
            <a href="#overview">Overview</a>
            <a href="#activity">Activity</a>
            <a href="#work">Pulls</a>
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
          <Kpi span label="Unique active users" info="People with at least one page view on Outlier in each window. Operator accounts and development builds are excluded." scope="Rolling windows · ignore the date range">
            {data.active.ok ? (
              <Figs items={[{ label: "24 hours", value: fmtInt(data.active.data.day) }, { label: "7 days", value: fmtInt(data.active.data.week) }, { label: "30 days", value: fmtInt(data.active.data.month) }]} />
            ) : (
              <Failed error={data.active.error} retry={refresh} />
            )}
          </Kpi>
          <Kpi span label="Active organisations" info="Organisations with at least one Outlier page view from a tagged person in each window." scope="Rolling windows · ignore the date range">
            {data.activeOrgs.ok ? <Figs items={[{ label: "7 days", value: fmtInt(data.activeOrgs.data.week) }, { label: "30 days", value: fmtInt(data.activeOrgs.data.month) }]} /> : <Failed error={data.activeOrgs.error} retry={refresh} />}
          </Kpi>
          <Kpi label="Creators added" scope={`Last ${days} days`}>
            {data.actions.ok ? (
              <>
                <span className={styles.kpiValue}>{fmtInt(creators?.events ?? 0)}</span>
                <span className={styles.muted}>
                  by {fmtInt(creators?.people ?? 0)} {creators?.people === 1 ? "person" : "people"}
                </span>
              </>
            ) : (
              <Failed error={data.actions.error} retry={refresh} />
            )}
          </Kpi>
          <Kpi label="Repurpose scripts" scope={`Last ${days} days`}>
            {data.actions.ok ? (
              <>
                <span className={styles.kpiValue}>{fmtInt(scripts?.events ?? 0)}</span>
                <span className={styles.muted}>
                  by {fmtInt(scripts?.people ?? 0)} {scripts?.people === 1 ? "person" : "people"}
                </span>
              </>
            ) : (
              <Failed error={data.actions.error} retry={refresh} />
            )}
          </Kpi>
          <Kpi span label="Outlier AI cost" info="The cost PostHog reports for Outlier’s Claude calls (post structure analysis and repurpose scripts), in US dollars. It includes calls made by operator accounts." scope={`Last ${days} days · US dollars (USD)`}>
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
      <Section id="activity" title="User and organisation activity" lead="Who is using Outlier, how often, and which screens they spend time on.">
        <div className={styles.cols2}>
          {data.dailyPeople.ok ? (
            <ChartCard
              title="People active each day"
              info="Distinct people with at least one Outlier page view that day."
              legend={legendFor(hasGap(data.dailyPeople.data))}
              chart={<LineChart name={`People active on Outlier each day over the last ${days} days`} data={data.dailyPeople.data.map((x) => ({ label: dayLabel(x.day), value: x.value, status: x.status }))} />}
              table={<DataTable columns={["Day", "People"]} rows={data.dailyPeople.data.map((x) => [dayLabel(x.day), x.status === "unavailable" ? "No data" : fmtInt(x.value)])} />}
            />
          ) : (
            <FailedCard error={data.dailyPeople.error} retry={refresh} />
          )}
          {data.screens.ok ? (
            data.screens.data.length === 0 ? (
              <section className={styles.card}>
                <h3 className={styles.cardTitle}>Screens visited</h3>
                <p className={styles.notice}>No Outlier page views in this period yet.</p>
              </section>
            ) : (
              <ChartCard
                title="Screens visited"
                info="Page views by Outlier screen, named as the sidebar names them. A post’s own page counts under Post pages."
                chart={<RankedBars name="Outlier screens by page views" format={fmtCompact} rows={data.screens.data.map((r) => ({ label: r.label, value: r.views, note: `${fmtInt(r.people)} ${r.people === 1 ? "person" : "people"}` }))} />}
                table={<DataTable columns={["Screen", "People", "Page views"]} align={["left", "right", "right"]} rows={data.screens.data.map((r) => [r.label, fmtInt(r.people), fmtInt(r.views)])} />}
              />
            )
          ) : (
            <FailedCard error={data.screens.error} retry={refresh} />
          )}
        </div>

        {data.topOrgs.ok ? (
          data.topOrgs.data.length === 0 ? (
            <section className={styles.card}>
              <h3 className={styles.cardTitle}>Organisation activity</h3>
              <p className={styles.notice}>No Outlier activity is tagged with an organisation in this period yet.</p>
            </section>
          ) : (
            <ChartCard
              title="Organisation activity"
              info={`Ranked by Outlier page views and actions in the last ${days} days. Names come from your own database; PostHog only holds anonymised ids.`}
              defaultView="table"
              chart={<RankedBars name="Organisations ranked by Outlier events" format={fmtCompact} rows={data.topOrgs.data.map((r) => ({ label: orgName(orgNames, r.id), value: r.events, note: `${fmtInt(r.creators)} ${r.creators === 1 ? "creator" : "creators"} · ${fmtInt(r.people)} ${r.people === 1 ? "person" : "people"}` }))} />}
              table={
                <DataTable
                  columns={["Organisation", "Active people", "Creators added", "Pulls", "Scripts", "Events", "Last activity"]}
                  align={["left", "right", "right", "right", "right", "right", "right"]}
                  rows={data.topOrgs.data.map((r) => [orgName(orgNames, r.id), fmtInt(r.people), fmtInt(r.creators), fmtInt(r.pulls), fmtInt(r.scripts), fmtInt(r.events), when(r.lastSeen)])}
                />
              }
              note="Active people are counted per organisation, so someone in two organisations appears in both. Pulls include scheduled ones, counted for the person who owns the creator."
            />
          )
        ) : (
          <FailedCard error={data.topOrgs.error} retry={refresh} />
        )}
      </Section>

      {/* ---- 3. pulls and analyses ---- */}
      <Section id="work" title="Pulls and analyses" lead="Fetching creators’ posts (Pull now and the daily schedule) and analysing posts (on request and automatically after a pull), as the server records them.">
        {data.work.ok ? (
          data.work.data.start === null ? (
            <section className={styles.card}>
              <h3 className={styles.cardTitle}>Nothing recorded yet</h3>
              <p className={styles.notice}>Pulls and post analyses are sent to PostHog from this release onwards. They’ll appear here after the next pull.</p>
            </section>
          ) : (
            (() => {
              const w = data.work.data;
              const since = new Date(`${w.start}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
              return (
                <>
                  <p className={styles.muted} style={{ margin: 0 }}>
                    Recorded since {since}; earlier days show “no data”, not zero.
                  </p>
                  <div className={`${styles.kpis} ${styles.kpisDense}`}>
                    <Kpi label="Pulls completed" scope={`Last ${days} days`}>
                      <span className={styles.kpiValue}>{fmtInt(w.pulls.completed)}</span>
                      <span className={styles.muted}>
                        {fmtInt(w.pulls.scheduled)} scheduled · {fmtInt(w.pulls.completed - w.pulls.scheduled)} Pull now
                      </span>
                    </Kpi>
                    {failureKpi("Pull failure rate", "Failed pulls as a share of finished ones (completed plus failed).", w.pulls.failed, w.pulls.completed, "pulls")}
                    <Kpi label="New posts found" info="Posts a pull saw for the first time. A creator’s first pull counts their whole recent history." scope={`Last ${days} days`}>
                      <span className={styles.kpiValue}>{fmtInt(w.pulls.newPosts)}</span>
                    </Kpi>
                    <Kpi label="Posts analysed" scope={`Last ${days} days`}>
                      <span className={styles.kpiValue}>{fmtInt(w.analyses.completed)}</span>
                      <span className={styles.muted}>
                        {fmtInt(w.analyses.auto)} automatic · {fmtInt(w.analyses.completed - w.analyses.auto)} on request
                      </span>
                    </Kpi>
                    {failureKpi("Analysis failure rate", "Failed post analyses as a share of finished ones (completed plus failed).", w.analyses.failed, w.analyses.completed, "analyses")}
                  </div>
                  <div className={styles.cols2}>
                    {workCard("Pulls per day", "Completed and failed pulls each day, scheduled and Pull now together. A pull skipped because the creator was fetched in the last 30 minutes isn’t counted.", "Pulls", w.pulls.series)}
                    {workCard("Post analyses per day", "Completed and failed post analyses each day, automatic and on request together.", "Post analyses", w.analyses.series)}
                  </div>
                  {data.failures.ok ? (
                    <ChartCard
                      title="Why they failed"
                      tableOnly
                      table={
                        data.failures.data.length === 0 ? (
                          <p className={styles.notice}>No failed pulls or analyses in this period.</p>
                        ) : (
                          <DataTable columns={["Work", "Cause", "Failures"]} align={["left", "left", "right"]} rows={data.failures.data.map((r) => [r.kind === "pull" ? "Pull" : "Post analysis", r.label, fmtInt(r.count)])} />
                        )
                      }
                      note="Causes are coarse groups the server sends; the error messages themselves stay in the app."
                    />
                  ) : (
                    <FailedCard error={data.failures.error} retry={refresh} />
                  )}
                </>
              );
            })()
          )
        ) : (
          <FailedCard error={data.work.error} retry={refresh} />
        )}
      </Section>

      {/* ---- 4. feature adoption ---- */}
      <Section id="adoption" title="Feature adoption" lead={`What people do in Outlier, for the last ${days} days. Each row is counted on its own: unique people and total events per action, not steps in a funnel.`}>
        {data.actions.ok ? (
          (() => {
            const used = data.actions.data.filter((r) => r.events > 0).sort((x, y) => y.events - x.events);
            return (
              <ChartCard
                title="Feature usage"
                info="Zero means the feature was available and nobody used it in this period, not that it’s missing."
                defaultView={used.length > 0 ? "chart" : "table"}
                chart={used.length > 0 ? <RankedBars name="Outlier actions by number of events" format={fmtCompact} rows={used.map((r) => ({ label: r.label, value: r.events, note: `${fmtInt(r.people)} ${r.people === 1 ? "person" : "people"}` }))} /> : undefined}
                table={<DataTable columns={["Action", "People", "Events"]} align={["left", "right", "right"]} rows={data.actions.data.map((r) => [r.label, fmtInt(r.people), fmtInt(r.events)])} />}
                note="Scheduled pulls and automatic analyses aren’t things a person did, so they’re only under Pulls and analyses."
              />
            );
          })()
        ) : (
          <FailedCard error={data.actions.error} retry={refresh} />
        )}
      </Section>

      {/* ---- 5. AI processing ---- */}
      <Section id="ai" title="AI processing efficiency" lead="What Outlier’s Claude calls cost and how quickly they respond. All money is in US dollars (USD) and includes calls made by operator accounts, so your own testing is counted.">
        <div className={`${styles.kpis} ${styles.kpisDense}`}>
          {data.ai.ok ? (
            <>
              <Kpi label="Total AI processing cost" scope={`Last ${days} days · USD`}>
                <span className={styles.kpiValue}>{fmtUsd(data.ai.data.cost)}</span>
              </Kpi>
              <Kpi label="Model calls" scope={`Last ${days} days`}>
                <span className={styles.kpiValue}>{fmtInt(data.ai.data.calls)}</span>
              </Kpi>
              <Kpi label="Average latency" info="Average time an Outlier model call took, with each task and model counted by how many calls it handled." scope={`Last ${days} days`}>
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
        </div>
        <div className={styles.cols2}>
          {data.ai.ok && (
            <ChartCard
              title="Outlier AI cost each day (USD)"
              legend={legendFor(hasGap(data.ai.data.series))}
              chart={<ColumnChart usd integer={false} format={fmtUsd} name={`Outlier AI cost each day over the last ${days} days, in US dollars`} data={data.ai.data.series.map((x) => ({ label: dayLabel(x.day), value: x.value, status: x.status }))} />}
              table={<DataTable columns={["Day", "Cost (USD)"]} rows={data.ai.data.series.map((x) => [dayLabel(x.day), x.status === "unavailable" ? "No data" : fmtUsd(x.value)])} />}
            />
          )}
          {data.aiTasks.ok ? (
            <ChartCard
              title="Cost by task"
              tableOnly
              table={data.aiTasks.data.length === 0 ? <p className={styles.notice}>No Outlier model calls in this period.</p> : <DataTable columns={["Task", "Model", "Calls", "Cost (USD)", "Average latency"]} align={["left", "left", "right", "right", "right"]} rows={data.aiTasks.data.map((r) => [r.label, r.model, fmtInt(r.calls), fmtUsd(r.cost), `${r.latencySeconds.toFixed(1)} s`])} />}
            />
          ) : (
            <FailedCard error={data.aiTasks.error} retry={refresh} />
          )}
        </div>
      </Section>

      {/* ---- 6. detail ---- */}
      <Section id="details" title="How these numbers are counted">
        <details className={styles.details}>
          <summary className={styles.summary}>What counts as Outlier activity</summary>
          <div className={styles.detailsBody}>
            <dl className={styles.defs}>
              <div>
                <dt>Page views</dt>
                <dd>Page views on the Outlier subdomain (and any old /outlier address). Screens are named from the first part of the address, so every post page counts under Post pages.</dd>
              </div>
              <div>
                <dt>Actions</dt>
                <dd>The events Outlier’s screens send (a creator added, a post favourited or unfavourited, a repurpose script generated, a post sent to a connected tool), plus pulls run with Pull now and posts analysed on request. Browser actions that fail before they finish aren’t counted.</dd>
              </div>
              <div>
                <dt>Pulls and analyses</dt>
                <dd>Sent by the server when each pull or post analysis finishes or fails, for the person who owns the creator, under their oldest organisation (their own workspace, normally). Outlier’s data belongs to a person, so someone in two organisations has their pulls counted under one. A pull skipped because it ran in the last 30 minutes, or held while fetching is paused, isn’t counted. Failure causes are coarse groups, never the error message.</dd>
              </div>
              <div>
                <dt>AI cost</dt>
                <dd>Claude calls whose name starts with “outlier_”: post structure analysis and repurpose scripts. Calls made by operator accounts are included.</dd>
              </div>
              <div>
                <dt>Signal’s view</dt>
                <dd>Signal’s dashboard counts page views and Claude calls across the whole app, so Outlier’s activity is in its totals too.</dd>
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
