"use client";

import { useState } from "react";
import Link from "next/link";
import { PLATFORM_LABEL, type Asset, type Criterion, type Platform } from "../../data";
import { dimensionsLabel, formatClock, ratioLabel } from "../../format";
import { assetTitle, displayName, readableTitle } from "../../presentation";
import { objectiveLabel } from "../../methodology";
import { Button, Card, Chip, Mono, Status, appStyles as s, cx, statusEmoji, type StatusKind } from "@/components/app/ui";
import { Segmented, Disclosure } from "@/components/app/controls";
import { Icon } from "@/components/app/icons";
import { type PdfOptions } from "./report-pdf";
import { ReportHeaderMenu } from "./report-header-menu";
import { ReanalyzeButton } from "./reanalyze-button";
import { useStatusAction } from "./report-review";
import { REVIEW_LABEL, type ReviewStatus } from "@/lib/signal/review";
import { Modal } from "@/components/app/modal";
import type { ShareState } from "@/lib/signal/shares";

export type VersionLink = { id: string; filename: string; score: number } | null | undefined;
export type TopFix = {
  title: string;
  clears: number;
  // True when the change is an evidence-backed refinement that no scored check depends on: it never says it addresses checks.
  refinement?: boolean;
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
  if (asset.format === "carousel") return ["Carousel", asset.slideCount ? `${asset.slideCount} slides` : null, ratio].filter(Boolean).join(" · ");
  return ["Static", ratio].filter(Boolean).join(" · ");
}

export { dimensionsLabel };

// The header shared by every tab of a report: where this sits (the library, the client), the creative's name, one line of its facts,
// and three things to do: upload a revision, share, and a menu for the rest (rename, export, send to). Yellow is reserved for the one
// decision on each tab, so nothing here competes with it. How the analysis was made (objective, method, file) is one click away.
export function ReportHeader({
  asset,
  pdf,
  previousVersion,
  nextVersion,
  clientName,
  canShare,
  share,
  canRename = false,
  versions,
  review,
}: {
  asset: Asset;
  pdf: PdfOptions;
  previousVersion?: VersionLink;
  nextVersion?: VersionLink;
  clientName?: string | null;
  // Whether this person can create share links (members and above).
  canShare?: boolean;
  share?: ShareState | null;
  // The version selector: shown only when there is more than one version. The panel it opens is the revision history.
  versions?: { count: number; index: number; onOpen: () => void };
  // Whether the analysis is marked complete (a person's decision, never the AI assessment), and how to open the status panel.
  review?: { status: ReviewStatus; canChange: boolean; onOpen: () => void } | null;
  // Members and above may rename a creative.
  canRename?: boolean;
}) {
  const title = assetTitle(asset);
  const [details, setDetails] = useState(false);
  const statusAction = useStatusAction(asset.id);
  const muted = { color: "var(--ws-ink-60)" } as const;
  return (
    <header style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <nav aria-label="Breadcrumb" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, ...muted, flexWrap: "wrap" }}>
        <Link href="/signal" style={{ color: "inherit" }}>
          Creative library
        </Link>
        {clientName && asset.clientId && (
          <>
            <Icon name="chevronRight" size={12} />
            <Link href={`/signal?client=${encodeURIComponent(asset.clientId)}`} style={{ color: "inherit" }}>
              {clientName}
            </Link>
          </>
        )}
      </nav>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px 16px" }}>
        <h1 title={asset.filename} style={{ margin: 0, fontSize: 24, lineHeight: 1.25, letterSpacing: "-0.02em", fontWeight: 700, minWidth: 0, flex: "1 1 260px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {title}
        </h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flex: "0 1 auto" }}>
          {review?.canChange && review.status === "in_progress" && (
            <Button variant="ghost" size="sm" disabled={statusAction.busy} onClick={() => statusAction.setStatus("analysis_complete")}>
              Mark review complete
            </Button>
          )}
          <ReanalyzeButton assetId={asset.id} platforms={asset.platforms} size="sm" variant="ghost" />
          <ReportHeaderMenu assetId={asset.id} filename={asset.filename} displayName={asset.displayName ?? null} canRename={canRename} pdf={pdf} onOpenRevisions={versions?.onOpen} share={canShare ? { initial: share ?? null } : null} review={review ? { label: REVIEW_LABEL[review.status], onOpen: review.onOpen } : null} onOpenDetails={() => setDetails(true)} />
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px 8px", fontSize: 13, ...muted }}>
        <span>{formatChip(asset)}</span>
        <span aria-hidden="true">·</span>
        <span>{asset.platforms.map((p) => PLATFORM_LABEL[p]).join(" + ")}</span>
        <span aria-hidden="true">·</span>
        <span>Analysed {asset.postedAt}</span>
        {review && (
          <>
            <span aria-hidden="true">·</span>
            <button type="button" onClick={review.onOpen} aria-haspopup="dialog" title="Open the analysis status" style={{ all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, minHeight: 24, fontWeight: 600, color: review.status === "analysis_complete" ? "var(--ws-success)" : "var(--ws-ink)", textDecoration: "underline", textUnderlineOffset: 3 }}>
              {REVIEW_LABEL[review.status]}
            </button>
          </>
        )}
        {versions && versions.count > 1 && (
          <>
            <span aria-hidden="true">·</span>
            <button type="button" onClick={versions.onOpen} aria-haspopup="dialog" title="Open the revision history" style={{ all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4, minHeight: 24, fontWeight: 600, color: "var(--ws-ink)", textDecoration: "underline", textUnderlineOffset: 3 }}>
              Version {versions.index + 1} of {versions.count}
            </button>
          </>
        )}
      </div>
      {details && (
        <Modal title="Analysis details" width={520} onClose={() => setDetails(false)}>
          <dl style={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "10px 20px", margin: 0, fontSize: 14 }}>
            {[
              ["Objective", objectiveLabel(asset.objective)],
              ...(asset.campaign ? [["Campaign", asset.campaign]] : []),
              ["Scoring method", `v${asset.methodologyVersion ?? "1.0.0"}`],
              ["File", asset.filename],
            ].map(([k, v]) => (
              <div key={k} style={{ display: "contents" }}>
                <dt style={muted}>{k}</dt>
                <dd style={{ margin: 0, overflowWrap: "anywhere" }}>{v}</dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}
      {(previousVersion || nextVersion) && (
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 13 }}>
          {previousVersion && (
            <Link href={`/signal/report/${previousVersion.id}`} style={{ color: "var(--ws-ink-60)" }}>
              ← Revision of {readableTitle(previousVersion.filename)} ({previousVersion.score ?? "incomplete"})
            </Link>
          )}
          {nextVersion && (
            <Link href={`/signal/report/${nextVersion.id}`} style={{ fontWeight: 600, color: "var(--ws-accent-text)" }}>
              Newer revision: {readableTitle(nextVersion.filename)} ({nextVersion.score ?? "incomplete"}) →
            </Link>
          )}
        </div>
      )}
    </header>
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
    <Disclosure
      open
      style={{ background: "var(--ws-surface)", border: "1px solid var(--ws-hairline)", borderRadius: "var(--ws-radius)", padding: "18px 22px" }}
      summary={
        <>
          <Mono style={{ fontSize: 11 }}>{title}</Mono>
          <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>
            {passing} / {criteria.length} pass
          </span>
        </>
      }
    >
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
    </Disclosure>
  );
}

// Always first in the right column — the single most useful thing to change.
export function TopFixCard({ topFix, onViewDetails }: { topFix: TopFix; onViewDetails?: () => void }) {
  if (!topFix.title) return null;
  return (
    <Card paper ring>
      <Mono className={s.cardLabel} style={{ fontSize: 10, color: "var(--ws-ink-45)" }}>
        Highest-impact change · {topFix.refinement || topFix.clears === 0 ? "creative refinement" : `addresses ${topFix.clears} check${topFix.clears === 1 ? "" : "s"}`}
        {topFix.priority ? ` · ${topFix.priority} priority` : ""}
      </Mono>
      <span style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.3 }}>{topFix.title}</span>
      <span style={{ fontSize: 14, color: "var(--ws-ink-45)", lineHeight: 1.5 }}>{topFix.body}</span>
      {topFix.timestamps && topFix.timestamps.length > 0 && (
        <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>
          <b>Where:</b> {topFix.timestamps.map((t) => formatClock(t)).join(", ")}
        </span>
      )}
      {topFix.benefit && (
        <span style={{ fontSize: 13, color: "var(--ws-ink-45)", lineHeight: 1.45 }}>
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
