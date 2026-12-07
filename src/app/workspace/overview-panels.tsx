import { getCreatorDetail } from "@/app/outlier/live-data";
import { getAssetDetail } from "@/app/signal/live-data";
import { Mono, StatusCountChip, appStyles as s } from "@/components/app/ui";

// The two slow parts of the Overview cards. Each one needs a whole extra
// lookup (a creator's posts, an analysis's criteria and signed preview URLs)
// that the rest of the card doesn't, so they stream in on their own inside a
// Suspense boundary — the cards, scores and headings paint straight away.

// Bars for a creator's latest posts. Every score is already "views ÷ that
// creator's own median", so the dashed median line sits where a bar would
// read 1.0 — no separate median series is needed.
function MedianBars({ scores }: { scores: number[] }) {
  if (scores.length === 0) return null;
  const max = Math.max(...scores, 1);
  const top = scores.indexOf(Math.max(...scores));
  return (
    <>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 5, height: 90, position: "relative" }} aria-hidden="true">
        {scores.map((score, i) => (
          <div
            key={i}
            style={{
              flex: 1,
              height: `${Math.max(8, (score / max) * 100)}%`,
              borderRadius: "4px 4px 0 0",
              background: i === top ? "var(--ws-accent)" : "var(--ws-hairline-strong)",
            }}
          />
        ))}
        <div style={{ position: "absolute", left: 0, right: 0, bottom: `${Math.min(100, (1 / max) * 100)}%`, borderTop: "1px dashed var(--ws-ink-45)" }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
          Last {scores.length} posts
        </Mono>
        <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
          — running median
        </Mono>
      </div>
    </>
  );
}

export async function CreatorRecentBars({ creatorId }: { creatorId: string }) {
  const detail = await getCreatorDetail(creatorId);
  if (!detail) return null;
  const recent = [...detail.posts].sort((a, b) => new Date(a.postedAtIso).getTime() - new Date(b.postedAtIso).getTime()).slice(-12);
  return <MedianBars scores={recent.map((p) => p.score)} />;
}

export async function LatestAssetDetails({ assetId }: { assetId: string }) {
  const detail = await getAssetDetail(assetId);
  if (!detail) return null;
  const counts = {
    pass: detail.criteria.filter((c) => c.verdict === "pass").length,
    partial: detail.criteria.filter((c) => c.verdict === "partial").length,
    fail: detail.criteria.filter((c) => c.verdict === "fail").length,
  };
  return (
    <>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <StatusCountChip kind="pass" count={counts.pass} />
        <StatusCountChip kind="partial" count={counts.partial} />
        <StatusCountChip kind="fail" count={counts.fail} />
      </div>
      {detail.topFix.title && (
        <div style={{ background: "var(--ws-surface-header)", borderRadius: "var(--ws-radius)", padding: "14px 16px", display: "flex", flexDirection: "column", gap: 6 }}>
          <Mono style={{ fontSize: 9, color: "var(--ws-accent)" }}>
            Top fix{detail.topFix.clears > 0 ? ` · clears ${detail.topFix.clears} check${detail.topFix.clears === 1 ? "" : "s"}` : ""}
          </Mono>
          <span style={{ fontSize: 14, lineHeight: 1.45 }}>{detail.topFix.title}</span>
        </div>
      )}
    </>
  );
}
