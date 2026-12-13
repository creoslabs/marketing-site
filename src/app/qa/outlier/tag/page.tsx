import type { Metadata } from "next";
import { HookTagView } from "@/app/outlier/tags/[tag]/tag-view";
import { OutlierFrame } from "../../outlier-frame";
import { FIXTURE_CREATORS, FIXTURE_POSTS } from "../../outlier-fixture";

export const metadata: Metadata = { title: "Outlier hook style fixture", robots: { index: false, follow: false } };

// A hook style page on synthetic data inside the real shell. Default: "Problem callout" (two creators). `?state=single` shows a hook only
// one creator uses (the Trends callout), `?state=empty` a hook with no posts, `?tag=<name>` any fixture tag. Development only.
export default async function OutlierTagFixture({ searchParams }: { searchParams: Promise<{ state?: string; tag?: string }> }) {
  const { state, tag } = await searchParams;
  const name = state === "empty" ? "Green screen" : state === "single" ? "Ranking" : (tag ?? "Problem callout");
  const key = name.trim().toLowerCase();
  const posts = FIXTURE_POSTS.filter((p) => p.hookTags.some((t) => t.trim().toLowerCase() === key)).sort((a, b) => b.score - a.score);
  const label = posts[0]?.hookTags.find((t) => t.trim().toLowerCase() === key) ?? name;
  return (
    <OutlierFrame>
      <HookTagView label={label} posts={posts} creators={FIXTURE_CREATORS} />
    </OutlierFrame>
  );
}
