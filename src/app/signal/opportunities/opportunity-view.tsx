"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Callout, Field, ItemList, Panel, PanelHead, Pill, SelectInput } from "@/components/signal/signal-ui";
import { labelFor } from "@/lib/signal/taxonomy";
import { MIN_CLASSIFIED, opportunityMap, type CellState } from "@/lib/signal/opportunity";
import { assetTitle, readinessTone } from "../presentation";
import { bandOf } from "../dashboard/overview-helpers";
import type { Asset } from "../data";
import o from "./opportunities.module.css";

// The fill says how much has been made; a gap says so in words, so no state relies on colour alone.
const STATE_CLASS: Record<CellState, string> = { frequent: o.many, infrequent: o.few, unobserved: o.gap, insufficient: o.counted };
const GAPS_SHOWN = 5;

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
          {creatives(map.sample)} labelled with an angle and a format{map.unclassified > 0 ? `; ${map.unclassified} not yet` : ""}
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
                            className={`${o.cell} ${STATE_CLASS[c.state]} ${c.state === "insufficient" && c.count > 0 ? o.few : ""} ${on ? o.on : ""}`}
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
          {map.enough ? (
            <ul className={o.legend} aria-label="Key">
              <li>
                <span className={`${o.swatch} ${o.many}`} aria-hidden="true" />
                {`Made often (${map.frequentAt} or more)`}
              </li>
              <li>
                <span className={`${o.swatch} ${o.few}`} aria-hidden="true" />
                Made less often
              </li>
              <li>
                <span className={`${o.swatch} ${o.gap}`} aria-hidden="true" />
                Not tried
              </li>
            </ul>
          ) : (
            <p className={o.legend}>Counts only, until {MIN_CLASSIFIED} creatives are labelled.</p>
          )}
        </Panel>
      )}

      {selected && (
        <Panel>
          <PanelHead
            overline={`${angleName(selected.angle)} with ${formatName(selected.format)}`}
            title={selected.assetIds.length === 0 ? (map.enough ? "Not tried yet" : "None so far") : creatives(selected.assetIds.length)}
            sub={selected.assetIds.length === 0 ? "No creative combines these. That is a gap in what has been made, not evidence it would work." : undefined}
          />
          {selected.assetIds.length > 0 && (
            <ul className={o.picked}>
              {selected.assetIds.map((id) => {
                const a = byId.get(id);
                if (!a) return null;
                const score = Math.round(a.score);
                return (
                  <li key={id}>
                    <Link href={`/signal/report/${id}`}>
                      <span>{assetTitle(a)}</span>
                      <span className={o.facts}>
                        <Pill tone={readinessTone(score)}>{`${score} · ${bandOf(score).short}`}</Pill>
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
