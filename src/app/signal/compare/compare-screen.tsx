import Link from "next/link";
import type { Asset } from "../data";
import { Thumb } from "../library-grid";
import { RenameButton } from "../rename-asset";
import { AssetPicker, ExportCompareButton, SwapButton } from "./compare-controls";
import { AppMain, Button, PageHeader } from "@/components/app/ui";
import { BAND_COLOUR } from "../band-colour";
import { bandOf } from "../dashboard/overview-helpers";
import { EmptyState } from "@/components/ws-empty-state";
import { Disclosure } from "@/components/app/controls";
import { Cell, ItemList, Panel, PanelHead, Pill, Table, TableHead, type PillTone } from "@/components/signal/signal-ui";
import { bandWord, compareDetail, type Comparison, type CompareRow, type Gap } from "@/lib/signal/compare";
import c from "./compare-screen.module.css";

const MAX_LIST = 8;

export type CompareSideView = {
  id: string;
  role: string;
  title: string;
  lib: Asset;
  ratio: number;
  meta: string;
  // Null when the analysis does not carry a readiness score (lib/signal/completeness.ts): the card says so and shows no number.
  score: number | null;
  displayName: string | null;
  filename: string;
};

export type CompareScreenProps =
  | { state: "empty" | "missing"; workspaceName?: string | null }
  | {
      state: "ready";
      // The client workspace being compared in; shown as the eyebrow so it is always clear whose creative this is.
      workspaceName?: string | null;
      cmp: Comparison;
      sides: [CompareSideView, CompareSideView];
      options: Array<{ id: string; filename: string; score: number | null }>;
      summary: string | null;
      // Null when the comparison cannot be exported (the two cannot be compared fairly): the action is disabled and says why.
      csv: string[][] | null;
      canEdit: boolean;
    };

function GapPanel({ title, tone, items, empty, names }: { title: string; tone: PillTone; items: Gap[]; empty: string; names: [string, string] }) {
  // Each value is named by its creative, so nobody has to remember which side an arrow points to.
  const shown = items.slice(0, MAX_LIST).map((g) => ({ key: g.name, label: g.label, detail: g.a === g.b ? `Both ${g.a.toLowerCase()}` : `${names[0]} ${g.a.toLowerCase()} · ${names[1]} ${g.b.toLowerCase()}` }));
  if (items.length > MAX_LIST) shown.push({ key: "more", label: `and ${items.length - MAX_LIST} more`, detail: "" });
  return (
    <Panel>
      <PanelHead title={title} action={<Pill tone={tone}>{items.length}</Pill>} />
      <ItemList items={shown} empty={empty} />
    </Panel>
  );
}

const TONE: Record<string, PillTone> = { Strong: "good", Improve: "amber", Weak: "bad", "Not scored": "neutral", Ready: "good", "Minor fixes": "amber", Revise: "amber", "Major revision": "bad" };

// One value in the aligned table: the number and its word, so the band is never carried by colour alone.
function Value({ score, word }: { score: number | null; word: string }) {
  return (
    <span className={c.value}>
      <b className={c.valueNum}>{score == null ? "—" : Math.round(score)}</b>
      <Pill tone={TONE[word] ?? "neutral"}>{word}</Pill>
    </span>
  );
}

// Every assessment on one row, each creative's value in its own column under its card.
function AlignedTable({ rows, names }: { rows: CompareRow[]; names: [string, string] }) {
  return (
    <Table columns="minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr)" label="Side-by-side assessment">
      <TableHead>
        <Cell header>Assessment</Cell>
        <Cell header>{names[0]}</Cell>
        <Cell header>{names[1]}</Cell>
      </TableHead>
      {rows.map((r) => (
        <div role="row" key={r.key} className={`${c.row} ${r.group !== "category" ? c.rowHead : ""}`}>
          <div role="cell" className={c.rowLabel}>
            <span>{r.label}</span>
            <small>{r.scope}</small>
          </div>
          <div role="cell">
            <Value score={r.a} word={r.wordA} />
          </div>
          <div role="cell">
            <Value score={r.b} word={r.wordB} />
          </div>
        </div>
      ))}
    </Table>
  );
}

const pair = (r: CompareRow, names: [string, string]) => `${names[0]} ${r.a ?? "—"} · ${names[1]} ${r.b ?? "—"}`;

// The comparison of two creatives. Scores are only set against each other when they were produced the same way (lib/signal/compare);
// otherwise there is no winner, no point difference, and the reasons are given with what to do next.
export function CompareScreen(props: CompareScreenProps) {
  if (props.state !== "ready") {
    return (
      <AppMain>
        <PageHeader eyebrow={props.workspaceName ?? "Workspace"} line1="Compare" line2="creatives" sub={props.workspaceName ? `Two creatives from ${props.workspaceName}, side by side, or an original against its revision.` : "Two creatives side by side, or an original against its revision."} />
        <Panel>
          <EmptyState
            title={props.state === "empty" ? "You need two scored creatives of the same format" : "Couldn’t load those creatives"}
            description={props.state === "empty" ? `Compare needs two analyses with a readiness score: two videos or two statics${props.workspaceName ? ` in ${props.workspaceName}` : ""}. Analyse another, or retry an incomplete one from its report. Each client workspace is compared on its own.` : "One of them may have been deleted. Pick two from the library."}
            action={
              <Button variant="primary" href="/signal">
                Open the library
              </Button>
            }
          />
        </Panel>
      </AppMain>
    );
  }

  const { cmp, sides, options, summary, csv, canEdit, workspaceName } = props;
  const shownIds = sides.map((s) => s.id);
  const revision = cmp.relationship === "revision";
  const names: [string, string] = revision ? ["Original", "Revision"] : ["Creative 1", "Creative 2"];
  return (
    <AppMain>
      <div className={c.page}>
        <PageHeader
          eyebrow={workspaceName ?? "Workspace"}
          line1={revision ? "Original vs." : "Compare"}
          line2={revision ? "revision" : "creatives"}
          sub={revision ? "An original and its revision, in that order." : `Two creatives${workspaceName ? ` from ${workspaceName}` : ""} side by side. Scores are set against each other only when they were produced the same way.`}
          actions={
            <span className={c.actions}>
              <SwapButton ids={shownIds} />
              <ExportCompareButton rows={csv} filename="signal-compare.csv" unavailable="Export is available once the two creatives can be compared" />
            </span>
          }
        />

        <div className={c.sides}>
          {sides.map((side, i) => (
            <Panel key={side.id} className={c.side}>
              <div className={c.sideHead}>
                <p className={c.role}>{side.role}</p>
                <AssetPicker current={side.id} position={i} ids={shownIds} options={options} className={c.picker} />
              </div>
              <Link href={`/signal/report/${side.id}`} aria-label={`Open the report for ${side.title}`} className={c.thumbLink}>
                <Thumb asset={side.lib} frame={{ width: "100%", height: 330, background: "var(--sg-surface-inverse)", borderRadius: "var(--sg-radius-inset)" }} />
              </Link>
              <div className={c.titleRow}>
                <Link href={`/signal/report/${side.id}`} className={c.titleLink} title={side.title}>
                  {side.title}
                </Link>
                <RenameButton assetId={side.id} current={side.displayName} filename={side.filename} canEdit={canEdit} />
              </div>
              <p className={c.meta}>{side.meta}</p>
              {side.score === null ? (
                // No number, bar, band or colour for an analysis that does not carry a score; the same words as the report and library.
                <div className={c.scoreRow}>
                  <span className={c.scoreSide}>
                    <span className={c.incompleteName}>Analysis incomplete</span>
                    <span className={c.scoreNote}>No readiness score. Open the report to retry.</span>
                  </span>
                </div>
              ) : (
              <div className={c.scoreRow}>
                {/* On the cream card the numeral stays ink (yellow on cream is 1.3:1); the band's colour is carried by the bar and the word. */}
                <span className={c.score}>{Math.round(side.score)}</span>
                <span className={c.scoreSide}>
                  <span className={c.scoreNote}>Readiness · {bandOf(side.score).short}</span>
                  <span className={c.scoreTrack} aria-hidden>
                    <span style={{ width: `${Math.max(0, Math.min(100, side.score))}%`, background: BAND_COLOUR[bandOf(side.score).tone as keyof typeof BAND_COLOUR] }} />
                  </span>
                </span>
              </div>
              )}
            </Panel>
          ))}
        </div>

        {!cmp.compatible && (
          <Panel>
            <PanelHead title="These two can’t be compared fairly yet" sub="No winner, point difference or improvement is shown, because setting these scores against each other would mislead." />
            <ul className={c.reasons}>
              {cmp.incompatibilities.map((i) => (
                <li key={i.code}>
                  {i.text} <b>Next:</b> {i.next}
                </li>
              ))}
            </ul>
            <p className={c.caveats}>Each creative’s own report is unchanged and still shows its full assessment.</p>
          </Panel>
        )}

        {cmp.compatible && (
          <>
            <Panel>
              <PanelHead
                flat
                overline={revision ? "What changed" : "What separates them"}
                title={summary}
                sub={
                  revision
                    ? `${cmp.resolved.length} issue${cmp.resolved.length === 1 ? "" : "s"} resolved, ${cmp.remaining.length} remaining, ${cmp.introduced.length} newly introduced.${cmp.biggestReason ? ` Largest contributor: ${cmp.biggestReason.label} (${pair(cmp.biggestReason, names)}).` : ""}`
                    : compareDetail(cmp)
                }
              />
              <AlignedTable rows={cmp.rows} names={names} />
              {cmp.placements.length > 1 && (
                <Disclosure summary="By placement">
                  <Table columns="minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr)" label="Readiness by placement">
                    <TableHead>
                      <Cell header>Placement</Cell>
                      <Cell header>{names[0]}</Cell>
                      <Cell header>{names[1]}</Cell>
                    </TableHead>
                    {cmp.placements.map((p) => {
                      const d = p.a != null && p.b != null ? p.b - p.a : null;
                      return (
                        <div role="row" key={p.label} className={c.row}>
                          <div role="cell" className={c.rowLabel}>
                            <span>{p.label}</span>
                            <small>{d == null || d === 0 ? "Same readiness" : `${d > 0 ? names[1] : names[0]} is ${Math.abs(d)} point${Math.abs(d) === 1 ? "" : "s"} higher here`}</small>
                          </div>
                          <div role="cell"><Value score={p.a} word={bandWord(p.a)} /></div>
                          <div role="cell"><Value score={p.b} word={bandWord(p.b)} /></div>
                        </div>
                      );
                    })}
                  </Table>
                </Disclosure>
              )}
            </Panel>
            <div className={c.gaps}>
              {revision ? (
                <>
                  <GapPanel title="Resolved" tone="good" items={cmp.resolved} names={names} empty="Nothing the original struggled with is now fixed." />
                  <GapPanel title="Remaining" tone="amber" items={cmp.remaining} names={names} empty="Nothing carried over." />
                  <GapPanel title="Newly introduced" tone="bad" items={cmp.introduced} names={names} empty="No new problems." />
                </>
              ) : (
                <>
                  <Panel>
                    <PanelHead title="Material differences" action={<Pill tone="amber">{cmp.material.length}</Pill>} />
                    <ItemList items={cmp.material.map((r) => ({ key: r.key, label: r.label, detail: pair(r, names) }))} empty="No category is a full level apart." />
                  </Panel>
                  <Panel>
                    <PanelHead title="Shared strengths" action={<Pill tone="good">{cmp.sharedStrengthRows.length}</Pill>} />
                    <ItemList items={cmp.sharedStrengthRows.map((r) => ({ key: r.key, label: r.label, detail: pair(r, names) }))} empty="No category is strong in both." />
                  </Panel>
                  <Panel>
                    <PanelHead title="Shared weaknesses" action={<Pill tone="bad">{cmp.sharedWeaknessRows.length}</Pill>} />
                    <ItemList items={cmp.sharedWeaknessRows.map((r) => ({ key: r.key, label: r.label, detail: pair(r, names) }))} empty="No category is weak in both." />
                  </Panel>
                </>
              )}
            </div>
            {cmp.differences.length > 0 && (
              <Panel>
                <Disclosure summary={<><span>Individual checks that differ</span><span>{cmp.differences.length}</span></>}>
                  <ItemList items={cmp.differences.map((g) => ({ key: g.name, label: g.label, detail: `${names[0]} ${g.a.toLowerCase()} · ${names[1]} ${g.b.toLowerCase()}` }))} empty="" />
                </Disclosure>
              </Panel>
            )}
            <div className={c.caveats}>
              {cmp.caveats.map((cv) => (
                <span key={cv}>{cv}</span>
              ))}
            </div>
          </>
        )}
      </div>
    </AppMain>
  );
}
