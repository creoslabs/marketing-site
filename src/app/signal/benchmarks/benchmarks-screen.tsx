import Link from "next/link";
import { PLATFORM_SHORT, type Asset, type FailureStreak, type FailureTheme } from "../data";
import { MIN_PEERS_FOR_COMPARISON } from "../methodology";
import { displayName } from "../presentation";
import { AppMain, PageHeader } from "@/components/app/ui";
import { BAND_COLOUR } from "../band-colour";
import { bandOf } from "../dashboard/overview-helpers";
import { ActionButton, Callout, ItemList, Meter, Panel, PanelHead, Pill } from "@/components/signal/signal-ui";
import type { Scored } from "@/lib/signal/completeness";
import b from "./benchmarks.module.css";

export type FormatBlock = {
  title: string;
  format: "static" | "video";
  // Only analyses that carry a readiness score (lib/signal/completeness.ts).
  assets: Scored<Asset>[];
  median: number;
  platformMedians: { platform: Asset["platforms"][number]; median: number }[];
  trend: number | null;
};

function FormatColumn({ title, format, assets, median, platformMedians, trend }: FormatBlock) {
  const sorted = [...assets].sort((a, c) => c.score - a.score);
  const sub = [
    trend !== null ? `${trend >= 0 ? "+" : "−"}${Math.abs(trend)} ${Math.abs(trend) === 1 ? "point" : "points"} vs earlier` : null,
    platformMedians.length > 1 ? platformMedians.map((p) => `${p.platform} median ${p.median}`).join(" · ") : null,
  ].filter(Boolean).join(" · ");
  return (
    <Panel>
      <PanelHead overline={title} title={sorted.length >= MIN_PEERS_FOR_COMPARISON ? `Median ${median}` : "No median yet"} sub={sub || (sorted.length < MIN_PEERS_FOR_COMPARISON && sorted.length > 0 ? `A median needs at least ${MIN_PEERS_FOR_COMPARISON} analyses in a format.` : undefined)} />
      {sorted.length === 0 ? (
        <div className={b.empty}>
          <p>Nothing analysed in this format yet.</p>
          <ActionButton variant="secondary" href="/signal/analyze">
            Analyse a {format}
          </ActionButton>
        </div>
      ) : (
        <ul className={b.rows}>
          {sorted.map((asset) => (
            <li key={asset.id}>
              <Link href={`/signal/report/${asset.id}`} className={b.row} title={asset.filename}>
                <Pill>{PLATFORM_SHORT[asset.platforms[0]]}</Pill>
                <Meter label={asset.filename} value={Math.round(asset.score)} fill={BAND_COLOUR[bandOf(asset.score).tone as keyof typeof BAND_COLOUR]} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ThemePanel({ overline, title, sub, themes, kind, streaks }: { overline: string; title: string; sub: string; themes: FailureTheme[]; kind: "fail" | "pass"; streaks?: FailureStreak[] }) {
  return (
    <Panel>
      <PanelHead overline={overline} title={title} sub={sub} />
      {streaks && streaks.length > 0 && (
        <div className={b.callouts}>
          {streaks.map((st) => (
            <Callout key={st.name} tone="amber">
              {displayName(st.name)} has been weak in your last {st.streak} uploads in a row.
            </Callout>
          ))}
        </div>
      )}
      <ItemList
        empty="Nothing recurs yet."
        items={themes.map((t) => ({
          key: t.name,
          label: (
            <span className={b.theme}>
              {displayName(t.name)} <Pill>Tier {t.tier}</Pill>
            </span>
          ),
          detail: `${kind === "fail" ? "Failed" : "Passed"} ${t.count}×`,
        }))}
      />
    </Panel>
  );
}

// Readiness compared within a format, plus what recurs. Static and video are never blended: they are scored against different criteria.
export function BenchmarksScreen({ context, formats, failureThemes, recurringPasses, failureStreaks }: { context: string | null; formats: FormatBlock[]; failureThemes: FailureTheme[]; recurringPasses: FailureTheme[]; failureStreaks: FailureStreak[] }) {
  return (
    <AppMain>
      <div className={b.page}>
        <PageHeader eyebrow={context ?? "Workspace"} line1="Benchmarks" sub="Creative readiness compared within a format. These are internal readiness scores, not campaign results." />
        <div className={b.pair}>
          {formats.map((f) => (
            <FormatColumn key={f.format} {...f} />
          ))}
        </div>
        <Callout title="Why these stay separate">A video and a static are scored against different criteria sets, so a 70 on each isn’t the same claim. Compare only ever shows the criteria two assets share, and never blends them into one number.</Callout>
        {(failureThemes.length > 0 || recurringPasses.length > 0) && (
          <div className={b.pair}>
            {failureThemes.length > 0 && <ThemePanel overline="Recurring failures" title="Checks that failed on more than one asset" sub="Exact counts." themes={failureThemes} kind="fail" streaks={failureStreaks} />}
            {recurringPasses.length > 0 && <ThemePanel overline="What your best work nails" title="Checks that pass on above-median assets" sub="Exact counts." themes={recurringPasses} kind="pass" />}
          </div>
        )}
      </div>
    </AppMain>
  );
}
