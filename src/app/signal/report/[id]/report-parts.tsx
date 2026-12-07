"use client";

import Link from "next/link";
import { PLATFORM_LABEL, type Asset, type Criterion, type Platform } from "../../data";
import { dimensionsLabel, formatClock, ratioLabel } from "../../format";
import { displayName, readableTitle } from "../../presentation";
import { objectiveLabel } from "../../methodology";
import { Button, Card, Chip, Mono, Status, appStyles as s, cx, statusEmoji, type StatusKind } from "@/components/app/ui";
import { Segmented } from "@/components/app/controls";
import { Icon } from "@/components/app/icons";
import { ExportPdfButton, type PdfOptions } from "./report-pdf";
import { ReanalyzeButton } from "./reanalyze-button";
import { CompareButton } from "./compare-button";
import { SendToMenu } from "@/components/integrations/send-to-menu";
import { ShareButton } from "./share-button";
import type { ShareState } from "@/lib/signal/shares";

export type VersionLink = { id: string; filename: string; score: number } | null | undefined;
export type TopFix = {
  title: string;
  clears: number;
  criteria: string[];
  body: string;
  // Where in the video the change applies, what should improve, how much it matters.
  timestamps?: number[];
  benefit?: string;
  priority?: "high" | "medium" | "low" | null;
};

export function formatTime(totalSeconds: number) {
  // Floors rather than rounds: this labels a position in the timeline.
  return formatClock(Math.floor(totalSeconds));
}

// The format chip in the report header. Dimensions and ratio come from the
// file itself (a 1080×1920 video is 9:16, whatever the placement prefers).
export function formatChip(asset: Asset): string {
  const ratio = asset.width && asset.height ? ratioLabel(asset.width, asset.height) : null;
  if (asset.format === "video") return ["Video", asset.duration, ratio].filter(Boolean).join(" · ");
  return ["Static", ratio].filter(Boolean).join(" · ");
}

export { dimensionsLabel };

// Top row of every report: back link, filename, format chip, platforms and
// date, revision links, and the three page-level actions.
export function ReportHeader({
  asset,
  pdf,
  previousVersion,
  nextVersion,
  clientName,
  canShare,
  share,
}: {
  asset: Asset;
  pdf: PdfOptions;
  previousVersion?: VersionLink;
  nextVersion?: VersionLink;
  clientName?: string | null;
  // Whether this person can create share links (members and above).
  canShare?: boolean;
  share?: ShareState | null;
}) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
      <Link href="/signal" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--ws-ink-45)" }}>
        <Icon name="chevronLeft" size={14} />
        Library
      </Link>
      <span className={s.disp} style={{ fontSize: 26, letterSpacing: "-0.02em", textTransform: "none" }} title={asset.filename}>
        {readableTitle(asset.filename)}
      </span>
      <Chip variant="outline">{formatChip(asset)}</Chip>
      {clientName && <Chip variant="paper">{clientName}</Chip>}
      {asset.campaign && <Chip variant="soft">{asset.campaign}</Chip>}
      <Chip variant="outline">{objectiveLabel(asset.objective)}</Chip>
      <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>
        {asset.platforms.map((p) => PLATFORM_LABEL[p]).join(" + ")} · {asset.postedAt} · Method v{asset.methodologyVersion ?? "1.0.0"}
      </span>
      {previousVersion && (
        <Link href={`/signal/report/${previousVersion.id}`} style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
          ← Revision of {previousVersion.filename} ({previousVersion.score})
        </Link>
      )}
      {nextVersion && (
        <Link href={`/signal/report/${nextVersion.id}`} style={{ fontSize: 12, fontWeight: 600, color: "var(--ws-accent)" }}>
          Newer revision: {nextVersion.filename} ({nextVersion.score}) →
        </Link>
      )}
      <div style={{ marginLeft: "auto", display: "flex", gap: 10, flexWrap: "wrap" }}>
        {canShare && <ShareButton assetId={asset.id} initial={share ?? null} />}
        <SendToMenu kind="signal" id={asset.id} product="signal" />
        <CompareButton assetId={asset.id} format={asset.format} />
        <ExportPdfButton assetId={asset.id} filename={asset.filename} options={pdf} />
        <ReanalyzeButton assetId={asset.id} platforms={asset.platforms} />
      </div>
    </div>
  );
}

// Ring gauge + verdict counts. The ring is the same weighted score
// computeScore() produces, drawn as a shape rather than spelled-out maths.
export function ScoreCard({
  score,
  chips,
  caption,
  note,
  platforms,
  selectedPlatform,
  onSelectPlatform,
  stale,
  revealed,
  scoreLabel,
  footnote,
}: {
  footnote?: string;
  score: number;
  // Small status chips under the score, e.g. "9 strong", "2 weak".
  chips: { text: string; tone?: "fail" | "soft" }[];
  caption: string;
  note: string;
  platforms: Platform[];
  selectedPlatform: Platform;
  onSelectPlatform: (p: Platform) => void;
  stale?: string | null;
  revealed: boolean;
  scoreLabel: string;
}) {
  const R = 54;
  const C = 2 * Math.PI * R;
  const arc = revealed ? (Math.min(100, score) / 100) * C : 0;
  return (
    <Card style={{ padding: 24 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 24 }}>
        <div style={{ position: "relative", width: 132, height: 132, flex: "none" }}>
          <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden="true">
            <circle cx="66" cy="66" r={R} fill="none" stroke="var(--ws-surface-header)" strokeWidth="12" />
            <circle
              cx="66"
              cy="66"
              r={R}
              fill="none"
              stroke="var(--ws-accent)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${arc} ${C}`}
              transform="rotate(-90 66 66)"
              style={{ transition: "stroke-dasharray 0.9s cubic-bezier(0.16, 1, 0.3, 1)" }}
            />
          </svg>
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <span className={s.disp} style={{ fontSize: 44, letterSpacing: "-0.05em", lineHeight: 0.9 }} aria-label={`Score ${scoreLabel} out of 100`}>
              {score}
            </span>
            <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
              /100
            </Mono>
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 220, display: "flex", flexDirection: "column", gap: 10 }}>
          <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
            {caption}
          </Mono>
          <span style={{ fontSize: 16, fontWeight: 700 }}>{note}</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {chips.map((c) => (
              <Chip key={c.text} variant={c.tone === "fail" ? "fail" : "soft"}>
                {c.text}
              </Chip>
            ))}
          </div>
          {platforms.length > 1 && (
            <Segmented
              label="Platform criteria"
              value={selectedPlatform}
              onChange={onSelectPlatform}
              options={platforms.map((p) => ({ value: p, label: PLATFORM_LABEL[p] }))}
            />
          )}
          {stale && <span style={{ fontSize: 13, color: "var(--ws-warn)", lineHeight: 1.4 }}>{stale}</span>}
          {footnote && <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.4 }}>{footnote}</span>}
        </div>
      </div>
    </Card>
  );
}

// Only drawn when there are enough other assets for a median to mean something.
export function MedianBar({ score, median, format }: { score: number; median: number | null; format: string }) {
  if (median === null) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ position: "relative", height: 8, borderRadius: 4, background: "var(--ws-surface-header)", overflow: "hidden" }}>
        <div style={{ width: `${score}%`, height: "100%", borderRadius: 4, background: "var(--ws-paper)" }} />
        <div style={{ position: "absolute", top: 0, bottom: 0, left: `${median}%`, width: 2, background: "var(--ws-accent)" }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
          0
        </Mono>
        <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
          {format} median {median}
        </Mono>
        <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
          100
        </Mono>
      </div>
    </div>
  );
}

// One tier as a native <details>: criteria with an emoji + text status, the
// evidence line underneath.
export function TierList({ title, criteria }: { title: string; criteria: Criterion[] }) {
  if (criteria.length === 0) return null;
  const passing = criteria.filter((c) => c.verdict === "pass").length;
  return (
    <details open style={{ background: "var(--ws-surface)", border: "1px solid var(--ws-hairline)", borderRadius: 20, padding: "18px 22px" }}>
      <summary style={{ cursor: "pointer", listStyle: "none", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <Mono style={{ fontSize: 11 }}>{title}</Mono>
        <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>
          {passing} / {criteria.length} pass
        </span>
      </summary>
      <div style={{ marginTop: 10 }}>
        {criteria.map((c) => (
          <div key={c.name} style={{ display: "flex", gap: 14, padding: "13px 0", borderTop: "1px solid var(--ws-hairline)" }}>
            <span className={s.emo} style={{ fontSize: 15 }} aria-hidden="true">
              {statusEmoji(c.verdict as StatusKind)}
            </span>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{c.name}</span>
              <span style={{ fontSize: 13, color: "var(--ws-ink-45)", lineHeight: 1.45 }}>{c.evidence}</span>
            </div>
            <Status kind={c.verdict as StatusKind} />
          </div>
        ))}
      </div>
    </details>
  );
}

// Always first in the right column — the single most useful thing to change.
export function TopFixCard({ topFix, onViewDetails }: { topFix: TopFix; onViewDetails?: () => void }) {
  if (!topFix.title) return null;
  return (
    <Card paper ring>
      <Mono className={s.cardLabel} style={{ fontSize: 10, color: "#55534d" }}>
        Highest-impact change · addresses {topFix.clears} check{topFix.clears === 1 ? "" : "s"}
        {topFix.priority ? ` · ${topFix.priority} priority` : ""}
      </Mono>
      <span style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.3 }}>{topFix.title}</span>
      <span style={{ fontSize: 14, color: "#46443f", lineHeight: 1.5 }}>{topFix.body}</span>
      {topFix.timestamps && topFix.timestamps.length > 0 && (
        <span style={{ fontSize: 13, color: "#46443f" }}>
          <b>Where:</b> {topFix.timestamps.map((t) => formatClock(t)).join(", ")}
        </span>
      )}
      {topFix.benefit && (
        <span style={{ fontSize: 13, color: "#46443f", lineHeight: 1.45 }}>
          <b>Why it helps:</b> {topFix.benefit}
        </span>
      )}
      {topFix.criteria.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {topFix.criteria.map((c) => (
            <Chip key={c} variant="white">
              {displayName(c)}
            </Chip>
          ))}
        </div>
      )}
      {onViewDetails && (
        <div>
          <button
            type="button"
            onClick={onViewDetails}
            style={{ padding: "9px 16px", borderRadius: 999, border: "1.5px solid var(--ws-paper-ink)", background: "transparent", color: "var(--ws-paper-ink)", font: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
          >
            See the full recommendation →
          </button>
        </div>
      )}
    </Card>
  );
}

export function FindingsHeader({ title, hint }: { title: string; hint: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
      <Mono className={s.cardLabel} style={{ fontSize: 11 }}>
        {title}
      </Mono>
      <Mono className={cx(s.cardLabel)} style={{ fontSize: 9 }}>
        {hint}
      </Mono>
    </div>
  );
}

export { Button };
