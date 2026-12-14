"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Callout, Field, Panel, PanelHead, SelectInput } from "@/components/signal/signal-ui";
import { labelFor } from "@/lib/signal/taxonomy";
import { MIN_CLASSIFIED, opportunityMap, type CellState } from "@/lib/signal/opportunity";
import { assetTitle } from "../presentation";
import type { Asset } from "../data";
import o from "./opportunities.module.css";

const STATE_LABEL: Record<CellState, string> = { frequent: "Frequently observed", infrequent: "Infrequently observed", unobserved: "Not observed", insufficient: "Insufficient data" };
const STATE_CLASS: Record<CellState, string> = { frequent: o.frequent, infrequent: o.infrequent, unobserved: o.unobserved, insufficient: o.insufficient };
// A shape as well as a fill, so the states do not rely on colour alone.
const MARK: Record<CellState, string> = { frequent: "●", infrequent: "◐", unobserved: "○", insufficient: "–" };

// Which messaging angles and creative formats a client has used, and where it has not. One map, with its evidence a click away.
export function OpportunityView({ assets }: { assets: Asset[] }) {
  const [format, setFormat] = useState<"all" | "video" | "static">("all");
  const [since, setSince] = useState<"all" | "90" | "30">("all");
  const [picked, setPicked] = useState<{ angle: string; format: string } | null>(null);
  const map = useMemo(() => opportunityMap(assets, { format, sinceDays: since === "all" ? null : Number(since) }), [assets, format, since]);
  const byId = new Map(assets.map((a) => [a.id, a]));
  const cell = (a: string, f: string) => map.cells.find((c) => c.angle === a && c.format === f);
  const selected = picked ? cell(picked.angle, picked.format) : null;

  return (
    <div className={o.page}>
      <div className={o.filters}>
        <div className={o.filter}>
          <Field label="Format" htmlFor="opp-format">
            <SelectInput id="opp-format" value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
              <option value="all">All formats</option>
              <option value="video">Video</option>
              <option value="static">Static</option>
            </SelectInput>
          </Field>
        </div>
        <div className={o.filter}>
          <Field label="Assessed" htmlFor="opp-since">
            <SelectInput id="opp-since" value={since} onChange={(e) => setSince(e.target.value as typeof since)}>
              <option value="all">Any time</option>
              <option value="90">Last 90 days</option>
              <option value="30">Last 30 days</option>
            </SelectInput>
          </Field>
        </div>
        <p className={o.sample}>
          {map.sample} creative{map.sample === 1 ? "" : "s"} with both labels{map.unclassified > 0 ? `, ${map.unclassified} left out for want of one` : ""}
        </p>
      </div>

      {!map.enough && (
        <Callout tone="amber" title="Not enough labelled creative yet">
          The map needs at least {MIN_CLASSIFIED} creatives that Signal has labelled with both a messaging angle and a format before it calls anything frequent or missing. There are {map.sample} so far. Cells show only what has been counted.
        </Callout>
      )}

      {map.cells.length === 0 ? (
        <Panel>
          <PanelHead flat title="Nothing is labelled yet" sub="Newly analysed creative is labelled automatically from its frames. You can change any label from a fixed list on the creative’s report (Overview, Creative labels)." />
        </Panel>
      ) : (
        <Panel flush>
          <PanelHead overline="Opportunity map" title="Messaging angle by creative format" sub="Each cell is the number of creatives. Select one to see them." />
          <div className={o.scroll}>
            <table className={o.map}>
              <caption className="sr-only">Messaging angle (rows) by creative format (columns), with the number of creatives in each cell.</caption>
              <thead>
                <tr>
                  <th scope="col">Angle</th>
                  {map.formats.map((f) => (
                    <th key={f.value} scope="col">
                      {f.label}
                      <small>{f.total}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {map.angles.map((a) => (
                  <tr key={a.value}>
                    <th scope="row">
                      {a.label}
                      <small>{a.total}</small>
                    </th>
                    {map.formats.map((f) => {
                      const c = cell(a.value, f.value)!;
                      const on = picked?.angle === a.value && picked.format === f.value;
                      return (
                        <td key={f.value}>
                          <button
                            type="button"
                            className={`${o.cell} ${STATE_CLASS[c.state]} ${on ? o.on : ""}`}
                            onClick={() => setPicked(on ? null : { angle: a.value, format: f.value })}
                            aria-pressed={on}
                            aria-label={`${a.label}, ${f.label}: ${c.count} creative${c.count === 1 ? "" : "s"}. ${STATE_LABEL[c.state]}`}
                          >
                            <span aria-hidden="true">{MARK[c.state]}</span>
                            {c.count}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className={o.legend} aria-label="Legend">
            {(Object.keys(STATE_LABEL) as CellState[]).map((st) => (
              <li key={st}>
                {MARK[st]} {STATE_LABEL[st]}
              </li>
            ))}
          </ul>
          <div style={{ height: 14 }} />
        </Panel>
      )}

      {selected && (
        <Panel>
          <PanelHead overline={`${labelFor("messagingAngle", selected.angle)} · ${labelFor("visualFormat", selected.format)}`} title={selected.assetIds.length === 0 ? "No creative combines these" : `${selected.assetIds.length} creative${selected.assetIds.length === 1 ? "" : "s"}`} sub={selected.assetIds.length === 0 ? "That is a gap in what has been made, not evidence it would work." : undefined} />
          {selected.assetIds.length > 0 && (
            <ul className={o.picked}>
              {selected.assetIds.map((id) => {
                const a = byId.get(id);
                return a ? (
                  <li key={id}>
                    <Link href={`/signal/report/${id}`}>
                      <span>{assetTitle(a)}</span>
                      <small>
                        {Math.round(a.score)} · {a.postedAt}
                      </small>
                    </Link>
                  </li>
                ) : null;
              })}
            </ul>
          )}
        </Panel>
      )}

      {map.hypotheses.length > 0 && (
        <Panel>
          <PanelHead overline="Hypotheses to test" title="Where this workspace has not tried" sub="Each is a gap in what has been made. None is a prediction." />
          <ul className={o.picked}>
            {map.hypotheses.map((h) => (
              <li key={h} style={{ padding: "8px 0", font: "var(--sg-type-body)", color: "var(--ws-ink)", borderBottom: "1px solid var(--ws-rule, var(--ws-hairline))" }}>
                {h}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <p className={o.note}>
        This map covers this workspace&rsquo;s own creative only. Signal does not collect competitor advertising, so there is no competitor coverage to compare with. Labels are Signal&rsquo;s inference from the frames unless your team corrected them.
      </p>
    </div>
  );
}
