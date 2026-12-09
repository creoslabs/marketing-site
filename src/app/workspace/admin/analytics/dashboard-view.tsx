import Link from "next/link";
import type { ReactNode } from "react";
import { Card, CardHead, Mono } from "@/components/app/ui";
import { RANGES, type Dashboard, type Panel, type Range } from "@/lib/analytics-dashboard";
import { ColumnChart, LineChart, RankedBars, TableView, Tile, dayLabel, fmtCompact, fmtInt, fmtUsd } from "./charts";

// Display only: takes the loaded numbers and the organisation names (resolved on the server, because PostHog
// only holds anonymised ids) and draws them. No fetching here, so it can be checked with sample data.

const sub = { fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 } as const;
const EVENT_NAME: Record<string, string> = { $pageview: "Page views", $ai_generation: "Claude calls", $exception: "Errors in the browser", $autocapture: "Clicks" };
const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))", gap: 20 } as const;

function Failed({ error }: { error: string }) {
  return (
    <p role="status" style={{ ...sub, margin: 0 }}>
      <span aria-hidden="true">⚠ </span>
      This panel couldn’t load. {error}
    </p>
  );
}

function Section<T>({ title, note, panel, children }: { title: string; note?: ReactNode; panel: Panel<T>; children: (data: T) => ReactNode }) {
  return (
    <Card style={{ padding: 24, gap: 14 }} as="section">
      <CardHead label={title} />
      {note && <span style={sub}>{note}</span>}
      {panel.ok ? children(panel.data) : <Failed error={panel.error} />}
    </Card>
  );
}

export function RangeLinks({ days, base }: { days: Range; base: string }) {
  return (
    <nav aria-label="Date range" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {RANGES.map((r) => (
        <Link key={r} href={`${base}?range=${r}`} aria-current={r === days ? "page" : undefined} style={{ minHeight: 32, display: "inline-flex", alignItems: "center", padding: "0 14px", borderRadius: 999, fontSize: 14, border: `1px solid ${r === days ? "var(--ws-accent)" : "var(--ws-hairline-strong)"}`, color: "var(--ws-ink)", background: r === days ? "var(--ws-accent-tint)" : "transparent" }}>
          {r} days
        </Link>
      ))}
    </nav>
  );
}

export function SetupNotice({ status }: { status?: { key: "set" | "missing"; projectId: "ok" | "missing" | "not a number" } }) {
  return (
    <Card style={{ padding: 24, gap: 12 }} as="section">
      <CardHead label="Connect PostHog for reading" />
      <p style={{ ...sub, margin: 0 }}>This dashboard reads from PostHog. Sending events only needs the public project token, which is already set. Reading needs two more settings in Vercel, then a redeploy:</p>
      {status && (
        <p role="status" style={{ ...sub, margin: 0 }}>
          <strong>What this server sees right now:</strong> API key {status.key === "set" ? "is set" : "is missing"}; project id {status.projectId === "ok" ? "looks right" : status.projectId === "missing" ? "is missing" : "is set but isn’t a plain number (use just the digits)"}. If both look right, the setting is probably on Preview only, or this deployment was built before it was added.
        </p>
      )}
      <ol style={{ ...sub, margin: 0, paddingLeft: 22, display: "flex", flexDirection: "column", gap: 6, listStyle: "decimal" }}>
        <li>
          <Mono>POSTHOG_PERSONAL_API_KEY</Mono>: a personal API key created in PostHog (account settings, Personal API keys) with the <strong>query:read</strong> scope only, limited to this project. Store it as a <strong>Secret</strong>, never with a <Mono>NEXT_PUBLIC_</Mono> name.
        </li>
        <li>
          <Mono>POSTHOG_PROJECT_ID</Mono>: the number in your PostHog project’s address, after <Mono>/project/</Mono>.
        </li>
        <li>
          Optional: <Mono>POSTHOG_APP_HOST</Mono>, only if your project isn’t on the US or EU cloud.
        </li>
      </ol>
    </Card>
  );
}

export function DashboardView({ data, orgNames, days, base }: { data: Dashboard; orgNames: Record<string, string>; days: Range; base: string }) {
  const a = data.analyses;
  const failRate = a.ok && a.data.completed + a.data.failed > 0 ? Math.round((a.data.failed / (a.data.completed + a.data.failed)) * 100) : null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 980 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <RangeLinks days={days} base={base} />
        <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>Updated {new Date(data.generatedAt).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}. Results are kept for up to 5 minutes.</span>
      </div>

      <Card style={{ padding: 24, gap: 18 }} as="section">
        <CardHead label="At a glance" />
        <div style={grid}>
          {data.active.ok ? (
            <>
              <Tile label="People active today" value={fmtInt(data.active.data.day)} note="last 24 hours" />
              <Tile label="People active, 7 days" value={fmtInt(data.active.data.week)} />
              <Tile label="People active, 30 days" value={fmtInt(data.active.data.month)} />
            </>
          ) : (
            <Failed error={data.active.error} />
          )}
          {data.activeOrgs.ok ? (
            <>
              <Tile label="Organisations active, 7 days" value={fmtInt(data.activeOrgs.data.week)} />
              <Tile label="Organisations active, 30 days" value={fmtInt(data.activeOrgs.data.month)} />
            </>
          ) : (
            <Failed error={data.activeOrgs.error} />
          )}
          {a.ok && (
            <Tile
              label={`Analyses completed, ${days} days`}
              value={fmtInt(a.data.completed)}
              note={
                <>
                  <span aria-hidden="true" style={{ color: a.data.failed > 0 ? "var(--ws-warn)" : undefined }}>
                    {a.data.failed > 0 ? "▲ " : ""}
                  </span>
                  {fmtInt(a.data.failed)} failed{failRate !== null ? ` · ${failRate}% failure rate` : ""}
                </>
              }
            />
          )}
          {data.ai.ok && <Tile label={`Claude cost, ${days} days`} value={fmtUsd(data.ai.data.cost)} note={`${fmtInt(data.ai.data.calls)} calls`} />}
        </div>
        <span style={sub}>People are counted by page views, so someone who never opens a page isn’t counted. Operator accounts and development builds are left out of browser and server events.</span>
      </Card>

      <Section title="People active each day" panel={data.dailyPeople} note="Distinct people with at least one page view that day.">
        {(d) => {
          const pts = d.map((x) => ({ label: dayLabel(x.day), value: x.value }));
          return (
            <>
              <LineChart data={pts} name={`People active each day over the last ${days} days`} />
              <TableView summary="Table view" columns={["Day", "People"]} rows={pts.map((p) => [p.label, fmtInt(p.value)])} />
            </>
          );
        }}
      </Section>

      <Section title="Analyses completed each day" panel={data.analyses} note="Failed analyses are counted in the total at the top and in the table, not drawn in this chart.">
        {(d) => {
          const pts = d.series.map((x) => ({ label: dayLabel(x.day), value: x.completed }));
          return (
            <>
              <ColumnChart data={pts} name={`Analyses completed each day over the last ${days} days`} />
              <TableView summary="Table view" columns={["Day", "Completed", "Failed"]} rows={d.series.map((x) => [dayLabel(x.day), fmtInt(x.completed), fmtInt(x.failed)])} />
            </>
          );
        }}
      </Section>

      <Section title="Most active organisations" panel={data.topOrgs} note={`Ranked by tracked events in the last ${days} days. Names come from your own database; PostHog only holds anonymised ids.`}>
        {(rows) =>
          rows.length === 0 ? (
            <span style={sub}>No events are tagged with an organisation yet.</span>
          ) : (
            <>
              <RankedBars name="Organisations ranked by events" format={fmtCompact} rows={rows.map((r) => ({ label: orgNames[r.id] ?? `Unmatched · ${r.id.slice(0, 6)}`, value: r.events, note: `${fmtInt(r.analyses)} ${r.analyses === 1 ? "analysis" : "analyses"} · ${fmtInt(r.people)} ${r.people === 1 ? "person" : "people"}` }))} />
              <TableView summary="Table view" columns={["Organisation", "Events", "Analyses", "People"]} rows={rows.map((r) => [orgNames[r.id] ?? `Unmatched · ${r.id.slice(0, 6)}`, fmtInt(r.events), fmtInt(r.analyses), fmtInt(r.people)])} />
            </>
          )
        }
      </Section>

      <Section title="What people do" panel={data.steps} note={`Unique people, and total events, for each product step in the last ${days} days. This is a count per step, not a strict funnel.`}>
        {(rows) => <TableView open summary="Table" columns={["Step", "People", "Events"]} rows={rows.map((r) => [r.label, fmtInt(r.people), fmtInt(r.events)])} />}
      </Section>

      <Section title="All activity" panel={data.events} note="Every tracked event, most frequent first. Page-leave and performance events are left out.">
        {(rows) => (rows.length === 0 ? <span style={sub}>Nothing tracked in this period.</span> : <RankedBars name="Events by name" format={fmtCompact} rows={rows.map((r) => ({ label: EVENT_NAME[r.event] ?? r.event, value: r.events }))} />)}
      </Section>

      <Section title="Claude cost" panel={data.ai} note="Cost reported by PostHog for each model call. It includes calls made by operator accounts, so your own testing is counted.">
        {(d) => {
          const pts = d.series.map((x) => ({ label: dayLabel(x.day), value: x.value }));
          return (
            <>
              <ColumnChart data={pts} format={fmtUsd} name={`Claude cost each day over the last ${days} days`} />
              <TableView summary="Table view" columns={["Day", "Cost (USD)"]} rows={pts.map((p) => [p.label, fmtUsd(p.value)])} />
              <span style={sub}>
                {fmtInt(d.tokensIn)} input tokens and {fmtInt(d.tokensOut)} output tokens across {fmtInt(d.calls)} calls.
              </span>
            </>
          );
        }}
      </Section>

      <Section title="Claude cost by model" panel={data.models}>
        {(rows) =>
          rows.length === 0 ? (
            <span style={sub}>No model calls in this period.</span>
          ) : (
            <TableView open summary="Table" columns={["Model", "Calls", "Cost (USD)", "Average latency"]} rows={rows.map((r) => [r.model, fmtInt(r.calls), fmtUsd(r.cost), `${r.latencySeconds.toFixed(1)} s`])} />
          )
        }
      </Section>
    </div>
  );
}
