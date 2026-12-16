"use client";

import { useState } from "react";
import v from "./placement-preview.module.css";
import { PLATFORM_LABEL, SAFE_ZONE_SIDES, SAFE_ZONE_THRESHOLDS, type Platform } from "@/app/signal/data";
import { fitInPlacement } from "@/app/signal/placements";
import { ratioLabel } from "@/app/signal/format";
import { guideForPlatform, SAFE_ZONE_GUIDES } from "@/app/signal/safe-zone-guides";
import { SafeZoneGuide } from "./safe-zone-guide";

// The creative inside one assessed placement's frame, with that placement's safe-zone margins drawn over the frame. A person switches
// between the placements the analysis assessed (and only those). The creative is always drawn whole, at its own shape: never stretched,
// never cropped. Where its shape differs from the placement's screen it sits in the middle with bars, and the caption says whether that
// is how the platform says it shows it or only how Signal draws it. Same language as the carousel slide's safe-zone view: shaded where
// the interface may cover the frame, dashed where key content should stay.
export function PlacementPreview({ placements, url, width, height, isVideo }: { placements: Platform[]; url: string | null; width: number | null; height: number | null; isVideo: boolean }) {
  const [current, setCurrent] = useState<Platform>(placements[0]);
  const platform = placements.includes(current) ? current : placements[0];
  if (!platform) return null;
  const w = width ?? 0;
  const h = height ?? 0;
  const known = w > 0 && h > 0;
  const fit = known ? fitInPlacement(platform, w, h) : null;
  const margins = SAFE_ZONE_THRESHOLDS[platform];
  // Meta's Stories and Reels also keep a margin at each side (from 2.4.0); other placements publish none, so none is drawn.
  const side = SAFE_ZONE_SIDES[platform] ?? 0;
  // Meta's Reels and Stories and TikTok are drawn with their screen guide, step beside the buttons included (safe-zone-guides.ts).
  const guide = guideForPlatform(platform);
  const covered = side ? `the top ${margins.topPct}%, the bottom ${margins.bottomPct}% and ${side}% at each side` : `the top ${margins.topPct}% and bottom ${margins.bottomPct}%`;
  const frameRatio = fit?.frameRatio ?? 9 / 16;
  const label = PLATFORM_LABEL[platform];
  const creativeShape = known ? ratioLabel(w, h) : "Unknown size";
  const frameShape = fit ? ratioLabel(Math.round(fit.frameRatio * 1000), 1000) : null;
  const mode = !fit ? null : fit.mode === "native" ? "Fills the frame" : fit.mode === "letterbox" ? "Bars above and below" : "Bars either side";

  return (
    <div className={v.preview}>
      {placements.length > 1 ? (
        <label className={v.pick}>
          <span className={v.srOnly}>Placement to preview</span>
          <select className={v.select} value={platform} onChange={(e) => setCurrent(e.target.value as Platform)}>
            {placements.map((p) => (
              <option key={p} value={p}>
                {PLATFORM_LABEL[p]}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className={v.single}>{label}</p>
      )}

      <div className={v.stage}>
        <div className={v.frame} style={{ aspectRatio: String(frameRatio), [frameRatio >= 1 ? "width" : "height"]: "100%" } as React.CSSProperties} role="img" aria-label={`${label} preview: the ${creativeShape} creative in a ${frameShape ?? "placement"} frame, ${mode?.toLowerCase() ?? "size unknown"}. ${guide ? `Safe zone guide: ${SAFE_ZONE_GUIDES[guide].describe}.` : `The interface may cover ${covered}.`}`}>
          {!fit && url && (
            // Size not recorded (an older analysis): drawn whole inside the frame, never cropped.
            // eslint-disable-next-line @next/next/no-img-element -- a signed storage URL or a data URL
            <img className={v.creative} src={url} alt="" style={{ inset: 0, width: "100%", height: "100%" }} />
          )}
          {fit && url && (
            // eslint-disable-next-line @next/next/no-img-element -- a signed storage URL or a data URL, not a static asset next/image can optimize
            <img className={v.creative} src={url} alt="" style={{ top: `${fit.contentTopPct}%`, left: `${fit.contentLeftPct}%`, width: `${fit.contentWidthPct}%`, height: `${fit.contentHeightPct}%` }} />
          )}
          {guide && <SafeZoneGuide id={guide} />}
          {!guide && <span className={`${v.band} ${v.top}`} style={{ height: `${margins.topPct}%` }} aria-hidden="true" />}
          {!guide && <span className={`${v.band} ${v.bottom}`} style={{ height: `${margins.bottomPct}%` }} aria-hidden="true" />}
          {!guide && side > 0 && (
            // Between the top and bottom bands, so no corner is shaded twice.
            <>
              <span className={v.band} style={{ left: 0, right: "auto", width: `${side}%`, top: `${margins.topPct}%`, bottom: `${margins.bottomPct}%` }} aria-hidden="true" />
              <span className={v.band} style={{ left: "auto", right: 0, width: `${side}%`, top: `${margins.topPct}%`, bottom: `${margins.bottomPct}%` }} aria-hidden="true" />
            </>
          )}
          {!guide && <span className={v.safe} style={{ top: `${margins.topPct}%`, bottom: `${margins.bottomPct}%`, left: `${side}%`, right: `${side}%` }} aria-hidden="true" />}
        </div>
      </div>

      <dl className={v.facts}>
        <div>
          <dt>Creative</dt>
          <dd>
            {creativeShape}
            {known ? ` · ${w}×${h}` : ""}
            {isVideo ? " · video" : ""}
          </dd>
        </div>
        <div>
          <dt>Placement</dt>
          <dd>
            {frameShape ?? "—"}
            {mode ? ` · ${mode}` : ""}
          </dd>
        </div>
      </dl>
      {fit?.note && <p className={v.note}>{fit.note}</p>}
      <p className={v.note}>
        {guide ? `Safe zone guide: ${SAFE_ZONE_GUIDES[guide].short}.` : `Shaded: ${covered}, which the ${label} interface may cover (Signal’s guideline).`}
      </p>
    </div>
  );
}
