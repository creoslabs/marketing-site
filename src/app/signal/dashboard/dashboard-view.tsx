import Link from "next/link";
import { Card, Mono, PageHeader, appStyles as s } from "@/components/app/ui";
import { Icon, type IconName } from "@/components/app/icons";
import type { Asset } from "../data";
import { readableTitle } from "../presentation";
import { DASH_RECENT, health, insights, monthlyAverages, readinessChange, revisionImprovement, scoreDistribution, uniqueCreatives } from "@/lib/signal/dashboard";
import { REVIEW_LABEL } from "@/lib/signal/review";

function Tile({ label, value, note, href, icon }: { label: string; value: string; note: string; href?: string; icon: IconName }) {
  const body = (
    <Card style={{ padding: 18, gap: 6, height: "100%" }}>
      <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--ws-ink-60)" }}>
        <Icon name={icon} size={14} />
        {label}
      </span>
      <span style={{ fontSize: 34, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.05 }}>{value}</span>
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

export function DashboardView({ assets, weaknesses, pending, workspace }: { assets: Asset[]; weaknesses: { name: string; label: string; weak: number; applicable: number }[]; pending: number; workspace: string | null }) {
  const h = health(assets);
  const change = readinessChange(assets);
  const months = monthlyAverages(assets);
  const dist = scoreDistribution(assets);
  const distMax = Math.max(1, ...dist.map((d) => d.count));
  const rev = revisionImprovement(assets);
  const { insights: found, withheld } = insights({ assets, weaknesses });

  const live30 = assets.filter((a) => !a.archivedAt);
  const recent = [...live30].sort((a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()).slice(0, DASH_RECENT);
  const revisions = live30.filter((a) => a.revisionOf).sort((a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()).slice(0, 3);
  const attention = uniqueCreatives(live30).filter((a) => (a.reviewStatus ?? "assessment_complete") === "revision_required" || a.score < 50).sort((a, b) => a.score - b.score).slice(0, 4);

  return (
    <>
      <PageHeader
        eyebrow={workspace ?? "Workspace"}
        line1="Overview"
        sub={`${h.unique} creative${h.unique === 1 ? "" : "s"} assessed${h.average !== null ? `, average readiness ${h.average} (${h.averageN} analysed under method v${h.method})` : ""}. Readiness rates creative against best practice; it is not a prediction of results.`}
      />

      <section aria-label="Creative health" style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))" }}>
        <Tile label="Assets assessed" value={String(h.unique)} note={h.analyses !== h.unique ? `${h.analyses} analyses across ${h.unique} unique files` : "Unique files"} href="/signal" icon="layers" />
        <Tile label="Average readiness" value={h.average === null ? "—" : String(h.average)} note={h.average === null ? "Not enough yet" : `Across ${h.averageN} creative${h.averageN === 1 ? "" : "s"}${h.mixedMethods ? `, method v${h.method} only` : ""}`} icon="chart" />
        <Tile label="Ready to test" value={String(h.readyToTest)} note="Readiness 85 or more. An assessment, not an approval" href="/signal?readiness=ready" icon="check" />
        <Tile label="Need revision" value={String(h.needRevision)} note="Readiness under 70, or marked revision required" href="/signal?readiness=revise" icon="alert" />
        <Tile label="Under review" value={String(h.underReview)} note={h.approved > 0 ? `${h.approved} approved for testing` : "Open human reviews"} href="/signal?review=open" icon="user" />
        <Tile label="Change, last 30 days" value={change ? `${change.delta >= 0 ? "+" : ""}${change.delta}` : "—"} note={change ? `${change.current} now vs ${change.previous} before (${change.nCurrent} and ${change.nPrevious} creatives)` : `Needs ${3} analyses in each of two 30-day periods`} icon="refresh" />
      </section>
      {pending > 0 && <div style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>{pending} analys{pending === 1 ? "is is" : "es are"} running now.</div>}

      <section aria-label="Strategic insights" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <Mono className={s.cardLabel}>What stands out</Mono>
        {found.length === 0 ? (
          <Card style={{ padding: 18 }}>
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Nothing stands out yet. Observations appear when there is enough assessed creative to support them, and each says how many analyses it rests on.</span>
          </Card>
        ) : (
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
            {found.map((i) => (
              <Card key={i.id} style={{ padding: 16, gap: 8 }}>
                <span style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14, lineHeight: 1.5 }}>
                  <Icon name={i.tone === "attention" ? "alert" : i.tone === "positive" ? "check" : "layers"} size={16} style={{ marginTop: 3, color: i.tone === "attention" ? "var(--ws-amber)" : i.tone === "positive" ? "var(--ws-success)" : "var(--ws-ink-60)" }} />
                  <span>{i.text}</span>
                </span>
                <span style={{ fontSize: 12, color: "var(--ws-ink-45)", display: "flex", gap: 12 }}>
                  Based on {i.basis} analys{i.basis === 1 ? "is" : "es"}
                  {i.href && <Link href={i.href} style={{ fontWeight: 600, color: "var(--ws-accent)" }}>View these</Link>}
                </span>
              </Card>
            ))}
          </div>
        )}
        {withheld.length > 0 && (
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.6 }}>
            {withheld.map((w) => <li key={w}>{w}</li>)}
          </ul>
        )}
      </section>

      <section aria-label="Quality trends" style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", alignItems: "start" }}>
        <Card style={{ padding: 18, gap: 10 }}>
          <Mono className={s.cardLabel}>Average readiness by month</Mono>
          {months ? <Trend points={months} /> : <span style={{ fontSize: 13, color: "var(--ws-ink-45)", lineHeight: 1.5 }}>A trend line appears once creative has been assessed in at least three different months. Showing it from less would draw a line through almost nothing.</span>}
          <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>One point per month, labelled with its value. Readiness is a rating against best practice, not measured results.</span>
        </Card>
        <Card style={{ padding: 18, gap: 12 }}>
          <Mono className={s.cardLabel}>Readiness distribution ({h.averageN} creatives)</Mono>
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
        <Card style={{ padding: 18, gap: 10 }}>
          <Mono className={s.cardLabel}>Most common weaknesses</Mono>
          {weaknesses.length === 0 ? (
            <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>No recurring weakness yet.</span>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
              {weaknesses.map((w) => (
                <li key={w.name} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14 }}>
                  <Link href={`/signal?issue=${encodeURIComponent(w.name)}`} style={{ fontWeight: 600 }}>{w.label}</Link>
                  <span style={{ color: "var(--ws-ink-60)", whiteSpace: "nowrap" }}>{w.weak} of {w.applicable}</span>
                </li>
              ))}
            </ul>
          )}
          <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Counts are creatives where the criterion is weak, out of those it was assessed on.</span>
        </Card>
        <Card style={{ padding: 18, gap: 10 }}>
          <Mono className={s.cardLabel}>Original against revision</Mono>
          {rev ? (
            <>
              <span style={{ fontSize: 28, fontWeight: 800 }}>{rev.meanDelta >= 0 ? "+" : ""}{rev.meanDelta}</span>
              <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Average change across {rev.pairs} revision{rev.pairs === 1 ? "" : "s"}; {rev.improved} improved. Only revisions scored under the same method as their original are compared.{rev.pairs < 3 ? " Too few to call a pattern." : ""}</span>
            </>
          ) : (
            <span style={{ fontSize: 13, color: "var(--ws-ink-45)", lineHeight: 1.5 }}>Upload a revision of a creative to see how it compares with the original.</span>
          )}
        </Card>
      </section>

      <section aria-label="Recent activity" style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", alignItems: "start" }}>
        <Card style={{ padding: 18, gap: 10 }}>
          <Mono className={s.cardLabel}>Recently assessed</Mono>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            {recent.map((a) => (
              <li key={a.id}>
                <Link href={`/signal/report/${a.id}`} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14 }}>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{readableTitle(a.filename)}</span>
                  <span style={{ color: "var(--ws-ink-60)", whiteSpace: "nowrap" }}><b>{Math.round(a.score)}</b> · {a.postedAt}</span>
                </Link>
              </li>
            ))}
          </ul>
          {revisions.length > 0 && (
            <>
              <Mono className={s.cardLabel} style={{ marginTop: 6 }}>Recent revisions</Mono>
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
                {revisions.map((a) => (
                  <li key={a.id}><Link href={`/signal/report/${a.id}`} style={{ fontSize: 14 }}>{readableTitle(a.filename)} <span style={{ color: "var(--ws-ink-60)" }}>· {Math.round(a.score)} · {a.postedAt}</span></Link></li>
                ))}
              </ul>
            </>
          )}
        </Card>
        <Card style={{ padding: 18, gap: 10 }}>
          <Mono className={s.cardLabel}>Needs attention</Mono>
          {attention.length === 0 ? (
            <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>Nothing is waiting on a revision and nothing scores under 50.</span>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              {attention.map((a) => (
                <li key={a.id}>
                  <Link href={`/signal/report/${a.id}`} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14 }}>
                    <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{readableTitle(a.filename)}</span>
                    <span style={{ color: "var(--ws-amber)", whiteSpace: "nowrap" }}>{Math.round(a.score)} · {REVIEW_LABEL[a.reviewStatus ?? "assessment_complete"]}</span>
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