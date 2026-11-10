import { getHookStylePatterns, getPostsByHookTag } from "../live-data";
import { BatchRepurposeButton } from "../creator-actions";
import { formatScore } from "../format";
import { Card, Mono, appStyles as s } from "@/components/app/ui";
import { MediaTile } from "@/components/app/media";

type Pattern = Awaited<ReturnType<typeof getHookStylePatterns>>[number];

// The "Worth repurposing" card for the top hook style. It needs every post
// carrying that tag, which the rest of the Trends page doesn't, so it streams
// in beside the ranked list instead of holding the whole page back.
export async function WorthRepurposing({ top }: { top: Pattern }) {
  const topPosts = await getPostsByHookTag(top.tag);
  const topThumbs = [...topPosts].sort((a, b) => b.score - a.score).slice(0, 2);
  const eligible = topPosts.filter((p) => p.analysisStatus === "done").length;

  return (
    <Card paper ring style={{ padding: 24 }}>
      <Mono className={s.cardLabel} style={{ fontSize: 10, color: "#55534d" }}>
        Worth repurposing
      </Mono>
      <span className={s.disp} style={{ fontSize: 30, lineHeight: 0.95 }}>
        {top.tag}
      </span>
      <span style={{ fontSize: 15, color: "#46443f", lineHeight: 1.5 }}>
        Averaged <b style={{ color: "#0b0b0a" }}>{formatScore(top.avgScore)}</b> across {top.postCount} posts from {top.creatorCount} creators you track.
        {eligible > 0 ? ` Turn the top ${Math.min(3, eligible)} into scripts for your own content.` : " Analyze a few of them to turn them into scripts."}
      </span>
      <div style={{ display: "flex", gap: 8 }}>
        {topThumbs.map((p) => (
          <div key={p.id} style={{ width: 70, flex: "none" }}>
            <MediaTile src={p.thumbnailUrl} height={110} emoji="🎬" />
          </div>
        ))}
      </div>
      <div>
        <BatchRepurposeButton posts={topPosts} variant="ink" size="md" />
      </div>
    </Card>
  );
}
