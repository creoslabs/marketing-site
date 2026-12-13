import type { Metadata } from "next";
import { getCreators, getPostsByHookTag } from "../../live-data";
import { HookTagView } from "./tag-view";

export async function generateMetadata(props: PageProps<"/outlier/tags/[tag]">): Promise<Metadata> {
  const { tag } = await props.params;
  return {
    title: `“${decodeURIComponent(tag)}” — Outlier`,
    robots: { index: false, follow: false },
  };
}

// The hook-tag rabbit hole: click a tag on one post (its own page, or a creator's ranked hook-style list) and land here on every post
// across the whole watchlist sharing it, ranked by score.
export default async function HookTagPage(props: PageProps<"/outlier/tags/[tag]">) {
  const { tag } = await props.params;
  const decoded = decodeURIComponent(tag);

  const [creators, posts] = await Promise.all([getCreators(), getPostsByHookTag(decoded)]);

  // Nicely-cased label from an actual match, since matching itself is lowercased/trimmed: falls back to the raw param if nothing matched.
  const label = posts[0]?.hookTags.find((t) => t.trim().toLowerCase() === decoded.trim().toLowerCase()) ?? decoded;
  const ranked = [...posts].sort((a, b) => b.score - a.score);

  return <HookTagView label={label} posts={ranked} creators={creators} />;
}
