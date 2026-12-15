"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Callout, Field, ItemList, Panel, PanelHead, Pill, SelectInput } from "@/components/signal/signal-ui";
import { labelFor } from "@/lib/signal/taxonomy";
import { MIN_CLASSIFIED, opportunityMap, testBrief } from "@/lib/signal/opportunity";
import { assetTitle, readinessTone } from "../presentation";
import { bandOf } from "../dashboard/overview-helpers";
import type { Asset } from "../data";
import o from "./opportunities.module.css";

// A heat map: the shade says how much has been made, from fewest to most on this map; the number is always shown and a gap says so
// in words, so nothing relies on colour alone.
const HEAT = [o.h1, o.h2, o.h3, o.h4, o.h5];
const GAPS_SHOWN = 5;

// The step (0-4) for a count, scaled so the smallest non-zero count is the palest and the largest the strongest.
function heatStep(count: number, max: number): number {
  if (max <= 1) return 2;
  return Math.round(((count - 1) / (max - 1)) * (HEAT.length - 1));
}

const creatives = (n: number) => `${n} creative${n === 1 ? "" : "s"}`;

// Which messaging angles and creative formats a client has used, and where it has not. The gaps come first, as ideas to test; the
// map below is the evidence, with the creatives behind each cell a click away.
export function OpportunityView({ assets }: { assets: Asset[] }) {
  const [media, setMedia] = useState<"all" | "video" | "static">("all");
  const [since, setSince] = useState<"all" | "90" | "30">("all");
  const [picked, setPicked] = useState<{ angle: string; format: string } | null>(null);
  const map = useMemo(() => opportunityMap(assets, { format: media, sinceDays: since === "all" ? null : Number(since) }), [assets, media, since]);
  const byId = new Map(assets.map((a) => [a.id, a]));
  const cell = (a: string, f: string) => map.cells.find((c) => c.angle === a && c.format === f);
  const selected = picked ? cell(picked.angle, picked.format) : null;
  const angleTotal = (v: string) => map.angles.find((x) => x.value === v)?.total ?? 0;
  const formatTotal = (v: string) => map.formats.find((x) => x.value === v)?.total ?? 0;
  const angleName = (v: string) => labelFor("messagingAngle", v);
  const formatName = (v: string) => labelFor("visualFormat", v);
  const hiddenGaps = Math.max(0, map.gaps.length - GAPS_SHOWN);
  const maxCount = Math.max(0, ...map.cells.map((c) => c.count));
  const shade = (count: number, gap: boolean) => (gap ? o.gap : count === 0 ? o.zero : HEAT[heatStep(count, maxCount)]);

  return (
    <div className={o.page}>
      <div className={o.filters}>
        <div className={o.filter}>
          <Field label="Media type" htmlFor="opp-media">
            <SelectInput id="opp-media" value={media} onChange={(e) => setMedia(e.target.value as typeof media)}>
              <option value="all">Video and static</option>
              <option value="video">Video</option>
              <option value="static">Static</option>
            </SelectInput>
          </Field>
        </div>
        <div className={o.filter}>
          <Field label="Analysed" htmlFor="opp-since">
            <SelectInput id="opp-since" value={since} onChange={(e) => setSince(e.target.value as typeof since)}>
              <option value="all">Any time</option>
              <option value="90">Last 90 days</option>
              <option value="30">Last 30 days</option>
            </SelectInput>
          </Field>
        </div>
        <p className={o.sample}>
          {creatives(map.sample)} labelled with an angle and a format
          {map.unclassified > 0 && (
            <>
              {"; "}
              <Link href="/signal?classified=incomplete">{map.unclassified} not yet</Link>
            </>
          )}
        </p>
      </div>

      {!map.enough && (
        <Callout tone="amber" title="Not enough labelled creative yet">
          Signal needs at least {MIN_CLASSIFIED} creatives labelled with both a messaging angle and a format before it calls anything common or untried. There are {map.sample} so far, so the map shows counts only.
        </Callout>
      )}

      {map.enough && (map.gaps.length > 0 || map.unusedAngles.length > 0) && (
        <Panel>
          <PanelHead overline="Ideas to test" title="Not tried yet" sub="An angle and a format this workspace already uses, never made together. Each is a hypothesis to test, not a prediction." />
          <ItemList
            empty="Every angle and format in use has been made together at least once."
            items={[
              ...map.gaps.slice(0, GAPS_SHOWN).map((g) => ({
                key: `${g.angle}|${g.format}`,
                label: (
                  <>
                    {angleName(g.angle)} <span className={o.with}>with</span> {formatName(g.format)}
                  </>
                ),
                detail: `Angle in ${angleTotal(g.angle)} · format in ${formatTotal(g.format)}`,
              })),
              ...(map.unusedAngles.length > 0
                ? [
                    {
                      key: "unused",
                      label: <span className={o.quiet}>{`Angles not used at all: ${map.unusedAngles.slice(0, 4).map((x) => x.label.toLowerCase()).join(", ")}${map.unusedAngles.length > 4 ? ` and ${map.unusedAngles.length - 4} more` : ""}`}</span>,
                      detail: `${map.unusedAngles.length} of ${map.unusedAngles.length + map.angles.length}`,
                    },
                  ]
                : []),
            ]}
          />
          {hiddenGaps > 0 && <p className={o.more}>{`${hiddenGaps} more combination${hiddenGaps === 1 ? " is" : "s are"} marked “Not tried” in the map below.`}</p>}
        </Panel>
      )}

      {map.cells.length === 0 ? (
        <Panel>
          <PanelHead flat title="Nothing is labelled yet" sub="Newly analysed creative is labelled automatically from its frames. You can change any label from a fixed list on the creative’s report (Overview, Creative labels)." />
        </Panel>
      ) : (
        <Panel flush>
          <PanelHead overline="Opportunity map" title="What has been made" sub="Messaging angles down the side, visual formats across the top. Each number counts the creatives that combine the two; select one to see them." />
          <div className={o.scroll}>
            <table className={o.map} style={{ "--cols": map.formats.length } as CSSProperties}>
              <caption className="sr-only">Messaging angle (rows) by visual format (columns), with the number of creatives in each cell.</caption>
              <thead>
                <tr>
                  <th scope="col">Angle</th>
                  {map.formats.map((f) => (
                    <th key={f.value} scope="col">
                      {f.label}
                      <small>{creatives(f.total)}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {map.angles.map((a) => (
                  <tr key={a.value}>
                    <th scope="row">
                      {a.label}
                      <small>{creatives(a.total)}</small>
                    </th>
                    {map.formats.map((f) => {
                      const c = cell(a.value, f.value)!;
                      const on = picked?.angle === a.value && picked.format === f.value;
                      const gap = c.state === "unobserved";
                      return (
                        <td key={f.value}>
                          <button
                            type="button"
                            className={`${o.cell} ${shade(c.count, gap)} ${on ? o.on : ""}`}
                            onClick={() => setPicked(on ? null : { angle: a.value, format: f.value })}
                            aria-pressed={on}
                            aria-label={`${a.label} with ${f.label}: ${gap ? "not tried" : creatives(c.count)}${c.state === "frequent" ? ", made often" : ""}`}
                          >
                            {gap ? "Not tried" : c.count}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className={o.legend} aria-label="Key">
            {maxCount > 0 && (
              <li>
                {creatives(1)}
                <span className={o.scale} aria-hidden="true">
                  {HEAT.map((h, i) => (
                    <span key={i} className={`${o.swatch} ${h}`} />
                  ))}
                </span>
                {creatives(maxCount)}
              </li>
            )}
            {map.enough ? (
              <li>
                <span className={`${o.swatch} ${o.gap}`} aria-hidden="true" />
                Not tried
              </li>
            ) : (
              <li>{`Counts only, until ${MIN_CLASSIFIED} creatives are labelled`}</li>
            )}
          </ul>
        </Panel>
      )}

      {selected && (
        <Panel>
          <PanelHead
            overline={`${angleName(selected.angle)} with ${formatName(selected.format)}`}
            title={selected.assetIds.length === 0 ? (map.enough ? "Not tried yet" : "None so far") : creatives(selected.assetIds.length)}
            sub={selected.assetIds.length === 0 ? "No creative combines these. That is a gap in what has been made, not evidence it would work." : undefined}
          />
          {selected.assetIds.length === 0 && map.enough && (() => {
            const brief = testBrief(selected.angle, selected.format, assets);
            const link = (id: string) => {
              const a = byId.get(id);
              return a ? (
                <Link key={id} href={`/signal/report/${id}`}>
                  {assetTitle(a)}
                </Link>
              ) : null;
            };
            return (
              <dl className={o.brief}>
                <div>
                  <dt>Concept to test</dt>
                  <dd>
                    <b>{brief.title}</b>
                    <br />
                    {brief.concept}
                  </dd>
                </div>
                <div>
                  <dt>Why test it</dt>
                  <dd>{brief.pattern}</dd>
                </div>
                <div>
                  <dt>Hypothesis</dt>
                  <dd>{brief.hypothesis}</dd>
                </div>
                <div>
                  <dt>Opening</dt>
                  <dd>{brief.hook}</dd>
                </div>
                <div>
                  <dt>Execution</dt>
                  <dd>{brief.structure}</dd>
                </div>
                <div>
                  <dt>What changes</dt>
                  <dd>{brief.variable}</dd>
                </div>
                <div>
                  <dt>What stays the same</dt>
                  <dd>{brief.constant}</dd>
                </div>
                {(brief.sameFormat.length > 0 || brief.sameAngle.length > 0) && (
                  <div>
                    <dt>Your creatives to start from</dt>
                    <dd className={o.briefLinks}>
                      {brief.sameFormat.map(link)}
                      {brief.sameAngle.map(link)}
                    </dd>
                  </div>
                )}
                {brief.evidenceNeeded && (
                  <div>
                    <dt>Evidence needed</dt>
                    <dd>{brief.evidenceNeeded}</dd>
                  </div>
                )}
                <div>
                  <dt>How to measure it</dt>
                  <dd>{brief.measure}</dd>
                </div>
              </dl>
            );
          })()}
          {selected.assetIds.length > 0 && (
            <ul className={o.picked}>
              {selected.assetIds.map((id) => {
                const a = byId.get(id);
                if (!a) return null;
                const score = a.score === null ? null : Math.round(a.score);
                return (
                  <li key={id}>
                    <Link href={`/signal/report/${id}`}>
                      <span>{assetTitle(a)}</span>
                      <span className={o.facts}>
                        {score === null ? <Pill>Analysis incomplete</Pill> : <Pill tone={readinessTone(score)}>{`${score} · ${bandOf(score).short}`}</Pill>}
                        <small>{a.postedAt}</small>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}

      <p className={o.note}>
        This map covers this workspace&rsquo;s own creative only. Signal does not collect competitor advertising, so there is no competitor coverage to compare with. Labels are Signal&rsquo;s inference from the frames unless your team corrected them.
      </p>
    </div>
  );
}
