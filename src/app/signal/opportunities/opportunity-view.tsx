"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Card, Mono, appStyles as s } from "@/components/app/ui";
import { Segmented } from "@/components/app/controls";
import { labelFor } from "@/lib/signal/taxonomy";
import { MIN_CLASSIFIED, opportunityMap, type CellState } from "@/lib/signal/opportunity";
import { readableTitle } from "../presentation";
import type { Asset } from "../data";

const STATE_LABEL: Record<CellState, string> = { frequent: "Frequently observed", infrequent: "Infrequently observed", unobserved: "Not observed", insufficient: "Insufficient data" };
const STATE_BG: Record<CellState, string> = { frequent: "var(--ws-accent)", infrequent: "var(--ws-amber-tint)", unobserved: "transparent", insufficient: "var(--ws-neutral-tint)" };
const STATE_INK: Record<CellState, string> = { frequent: "var(--ws-accent-ink)", infrequent: "var(--ws-ink)", unobserved: "var(--ws-ink-45)", insufficient: "var(--ws-ink-45)" };
// A shape as well as a colour, so the states do not rely on colour alone.
const MARK: Record<CellState, string> = { frequent: "●", infrequent: "◐", unobserved: "○", insufficient: "–" };

export function OpportunityView({ assets }: { assets: Asset[] }) {
  const [format, setFormat] = useState<"all" | "video" | "static">("all");
  const [since, setSince] = useState<"all" | "90" | "30">("all");
  const [picked, setPicked] = useState<{ angle: string; format: string } | null>(null);
  const map = useMemo(() => opportunityMap(assets, { format, sinceDays: since === "all" ? null : Number(since) }), [assets, format, since]);
  const byId = new Map(assets.map((a) => [a.id, a]));
  const cell = (a: string, f: string) => map.cells.find((c) => c.angle === a && c.format === f);
  const selected = picked ? cell(picked.angle, picked.format) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
        <Segmented label="Format" value={format} onChange={setFormat} options={[{ value: "all", label: "All" }, { value: "video", label: "Video" }, { value: "static", label: "Static" }]} />
        <Segmented label="Assessed" value={since} onChange={setSince} options={[{ value: "all", label: "Any time" }, { value: "90", label: "Last 90 days" }, { value: "30", label: "Last 30 days" }]} />
        <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
          {map.sample} creative{map.sample === 1 ? "" : "s"} with both labels{map.unclassified > 0 ? `, ${map.unclassified} left out for want of one` : ""}
        </span>
      </div>

      {!map.enough && (
        <Card style={{ padding: 18 }}>
          <span style={{ fontSize: 14, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>
            The map needs at least {MIN_CLASSIFIED} creatives that Signal has labelled with both a messaging angle and a format before it calls anything frequent or missing. There are {map.sample} so far. Cells below show only what has been counted.
          </span>
        </Card>
      )}

      {map.cells.length === 0 ? (
        <Card style={{ padding: 18 }}>
          <span style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>Nothing is labelled yet. Newly analysed creative is labelled automatically from its frames; you can correct any label on the creative&rsquo;s Review tab.</span>
        </Card>
      ) : (
        <Card style={{ padding: 0, overflowX: "auto" }}>
          <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 480 }}>
            <caption style={{ textAlign: "left", padding: "14px 16px", fontSize: 13, color: "var(--ws-ink-60)" }}>Messaging angle (rows) by creative format (columns). Each cell is the number of creatives; select one to see them.</caption>
            <thead>
              <tr>
                <th scope="col" style={{ padding: "8px 12px", textAlign: "left", fontSize: 12, color: "var(--ws-ink-45)" }}>Angle</th>
                {map.formats.map((f) => (
                  <th key={f.value} scope="col" style={{ padding: "8px 12px", fontSize: 12, color: "var(--ws-ink-60)", fontWeight: 600 }}>
                    {f.label}
                    <div style={{ fontWeight: 400, color: "var(--ws-ink-45)" }}>{f.total}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {map.angles.map((a) => (
                <tr key={a.value}>
                  <th scope="row" style={{ padding: "8px 12px", textAlign: "left", fontSize: 13, fontWeight: 600 }}>
                    {a.label}
                    <span style={{ fontWeight: 400, color: "var(--ws-ink-45)" }}> · {a.total}</span>
                  </th>
                  {map.formats.map((f) => {
                    const c = cell(a.value, f.value)!;
                    const on = picked?.angle === a.value && picked.format === f.value;
                    return (
                      <td key={f.value} style={{ padding: 4, textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => setPicked(on ? null : { angle: a.value, format: f.value })}
                          aria-pressed={on}
                          aria-label={`${a.label}, ${f.label}: ${c.count} creative${c.count === 1 ? "" : "s"}. ${STATE_LABEL[c.state]}`}
                          style={{ width: "100%", minWidth: 70, height: 44, borderRadius: 8, border: on ? "2px solid var(--ws-ink)" : "1px solid var(--ws-hairline-strong)", background: STATE_BG[c.state], color: STATE_INK[c.state], font: "inherit", fontWeight: 700, cursor: "pointer" }}
                        >
                          <span aria-hidden="true" style={{ marginRight: 6 }}>{MARK[c.state]}</span>
                          {c.count}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 12, color: "var(--ws-ink-60)" }} aria-label="Legend">
        {(Object.keys(STATE_LABEL) as CellState[]).map((st) => (
          <span key={st}>
            <span aria-hidden="true" style={{ display: "inline-block", width: 16, height: 16, borderRadius: 4, verticalAlign: "-3px", marginRight: 6, background: STATE_BG[st], border: "1px solid var(--ws-hairline-strong)" }} /> {MARK[st]} {STATE_LABEL[st]}
          </span>
        ))}
      </div>

      {selected && (
        <Card style={{ padding: 18, gap: 10 }}>
          <Mono className={s.cardLabel}>
            {labelFor("messagingAngle", selected.angle)} · {labelFor("visualFormat", selected.format)}
          </Mono>
          {selected.assetIds.length === 0 ? (
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>No creative here combines these. That is a gap in what has been made, not evidence it would work.</span>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
              {selected.assetIds.map((id) => {
                const a = byId.get(id);
                return a ? (
                  <li key={id}>
                    <Link href={`/signal/report/${id}`} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14 }}>
                      <span>{readableTitle(a.filename)}</span>
                      <span style={{ color: "var(--ws-ink-60)" }}>{Math.round(a.score)} · {a.postedAt}</span>
                    </Link>
                  </li>
                ) : null;
              })}
            </ul>
          )}
        </Card>
      )}

      {map.hypotheses.length > 0 && (
        <Card style={{ padding: 18, gap: 10 }}>
          <Mono className={s.cardLabel}>Hypotheses to test</Mono>
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 8, fontSize: 14, lineHeight: 1.5 }}>
            {map.hypotheses.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </Card>
      )}

      <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.55 }}>
        This map covers this workspace&rsquo;s own creative only. Signal does not collect competitor advertising, so there is no competitor coverage to compare with. Labels are Signal&rsquo;s inference from the frames unless your team corrected them.
      </span>
    </div>
  );
}
