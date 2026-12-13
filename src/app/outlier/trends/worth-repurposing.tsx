import Link from "next/link";
import type { Post } from "../data";
import type { HookStylePattern } from "../live-data";
import { getPostsByHookTag } from "../live-data";
import { BatchRepurposeButton } from "../creator-actions";
import { formatScore } from "../format";
import { FeatureActions, FeatureCard, FeatureText } from "@/components/outlier/outlier-ui";
import { PostStage } from "@/components/outlier/post-card";
import t from "./trends.module.css";

// The "Worth repurposing" card for the top hook style: the cream feature card, the one focal point of Trends. It needs every post carrying
// that tag, which the rest of the page doesn't, so the loader below streams it in beside the ranked list instead of holding the page back.
export async function WorthRepurposing({ top }: { top: HookStylePattern }) {
  const posts = await getPostsByHookTag(top.tag);
  return <WorthRepurposingCard top={top} posts={posts} />;
}

// Presentational: the same card from data already loaded (the fixture renders this directly).
export function WorthRepurposingCard({ top, posts }: { top: HookStylePattern; posts: Post[] }) {
  const thumbs = [...posts].sort((a, b) => b.score - a.score).slice(0, 2);
  const eligible = posts.filter((p) => p.analysisStatus === "done").length;

  return (
    <FeatureCard kicker="Worth repurposing" title={top.tag} aria-label={`Worth repurposing: ${top.tag}`}>
      <FeatureText>
        Averaged <b>{formatScore(top.avgScore)}</b> across {top.postCount} post{top.postCount === 1 ? "" : "s"} from {top.creatorCount} creator{top.creatorCount === 1 ? "" : "s"} you track.
        {eligible > 0 ? ` Turn the top ${Math.min(3, eligible)} into scripts for your own content.` : " Analyse a few of them to turn them into scripts."}
      </FeatureText>
      {thumbs.length > 0 && (
        <div className={t.thumbs}>
          {thumbs.map((p) => (
            <Link key={p.id} href={`/outlier/video/${p.id}`} className={t.thumb} aria-label={`Open the post: ${p.caption.split("\n")[0] || "Untitled post"}`}>
              <PostStage src={p.thumbnailUrl} width={70} height={110} imageSizes="70px" />
            </Link>
          ))}
        </div>
      )}
      <FeatureActions>
        <BatchRepurposeButton posts={posts} variant="ink" size="md" />
      </FeatureActions>
    </FeatureCard>
  );
}
