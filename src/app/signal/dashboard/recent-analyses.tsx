"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, appStyles } from "@/components/app/ui";
import { Icon } from "@/components/app/icons";
import { FORMAT_LABEL, PLATFORM_LABEL, type Asset, type Platform } from "../data";
import { assetTitle } from "../presentation";
import { Thumb } from "../library-grid";
import { bandOf, placementLabel, ratioLabel } from "./overview-helpers";
import { BAND_COLOUR } from "../band-colour";
import { PlatformTile } from "./platform-tile";
import s from "./overview.module.css";

// The most recently assessed creatives, newest first. The platform filter narrows the rows shown here; it does not reach the figures
// elsewhere on the page.
// The score bar takes the band's colour (see band-colour.ts).
const BAR = BAND_COLOUR;

export function RecentAnalyses({ assets }: { assets: Asset[] }) {
  const [platform, setPlatform] = useState<Platform | "all">("all");
  const platforms = [...new Set(assets.flatMap((a) => a.platforms.slice(0, 1)))];
  const rows = platform === "all" ? assets : assets.filter((a) => a.platforms[0] === platform);

  return (
    <section className={s.section} aria-label="Recent analyses">
      <div className={s.sectionHead}>
        <div>
          <h2 className={s.sectionTitle}>Recent analyses</h2>
          <p className={s.sectionSub}>The latest creative checks in this workspace.</p>
        </div>
        <div className={s.sectionTools}>
          {platforms.length > 1 && (
            <select aria-label="Filter by placement" value={platform} onChange={(e) => setPlatform(e.target.value as Platform | "all")} style={{ width: "auto", minWidth: 115, fontSize: 10, backgroundColor: "var(--sg-surface-control)", borderColor: "var(--sg-line-control)", color: "var(--ws-ink-60)" }} className={appStyles.input}>
              <option value="all">All placements</option>
              {platforms.map((p) => (
                <option key={p} value={p}>
                  {PLATFORM_LABEL[p]}
                </option>
              ))}
            </select>
          )}
          <Button href="/signal" icon="arrowRight">
            View all
          </Button>
        </div>
      </div>

      <div className={s.table} role="table" aria-label="Recently assessed creatives">
        <div className={`${s.row} ${s.headRow}`} role="row">
          <span role="columnheader">Creative</span>
          <span role="columnheader">Placement</span>
          <span role="columnheader">Readiness</span>
          <span role="columnheader">Band</span>
          <span role="columnheader">Assessed</span>
          <span role="columnheader" aria-label="Open" />
        </div>
        {rows.length === 0 ? (
          <div className={s.empty}>No creatives for this placement yet.</div>
        ) : (
          rows.map((a) => {
            const band = bandOf(a.score);
            const title = assetTitle(a);
            return (
              <Link key={a.id} href={`/signal/report/${a.id}`} className={s.row} role="row" aria-label={`${title}, ${a.completeness?.scored === false ? "analysis incomplete" : `readiness ${Math.round(a.score)}, ${band.label}`}. Open report`}>
                <span className={s.creative} role="cell">
                  <Thumb asset={a} fit="cover" frame={{ width: 39, height: 43, flex: "none", borderRadius: 5 }} />
                  <span className={s.creativeText}>
                    <span className={s.creativeName}>{title}</span>
                    <span className={s.creativeMeta}>
                      {FORMAT_LABEL[a.format]} · {ratioLabel(a)}
                    </span>
                  </span>
                </span>
                <span className={s.cell} role="cell">
                  {a.platforms[0] && <PlatformTile platform={a.platforms[0]} size={19} />}
                  {placementLabel(a)}
                </span>
                <span className={s.scoreCell} role="cell">
                  <span className={s.scoreNum}>{a.completeness?.scored === false ? "—" : Math.round(a.score)}</span>
                  <span className={s.bar} aria-hidden="true">
                    {a.completeness?.scored !== false && <span className={s.barFill} style={{ width: `${Math.max(0, Math.min(100, a.score))}%`, background: BAR[band.tone] }} />}
                  </span>
                </span>
                <span role="cell">
                  {a.completeness?.scored === false ? (
                    <span className={s.chip} title="Not enough could be assessed for a readiness score">
                      <Icon name="alert" size={12} />
                      Incomplete
                    </span>
                  ) : (
                  <span className={`${s.chip} ${s[band.tone]}`} title={band.label}>
                    <Icon name={band.tone === "toneReady" || band.tone === "toneMinor" ? "check" : "alert"} size={12} />
                    {band.short}
                  </span>
                  )}
                </span>
                <span className={`${s.cell} ${s.cellDate}`} role="cell">
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}>
                    <circle cx="7" cy="7" r="5.6" />
                    <path d="M7 3.9V7l2.1 1.3" />
                  </svg>
                  {a.postedAt}
                </span>
                <span className={s.go} role="cell" aria-hidden="true">
                  <Icon name="chevronRight" size={16} />
                </span>
              </Link>
            );
          })
        )}
      </div>
    </section>
  );
}
