import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPostDetail, getCollections } from "../../live-data";
import { PostView } from "../post-view";

export async function generateMetadata(props: PageProps<"/outlier/video/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const detail = await getPostDetail(id);
  return {
    title: detail ? `${detail.post.score.toFixed(1)}× — Outlier` : "Video — Outlier",
    robots: { index: false, follow: false },
  };
}

// Thin loader: the post, its creator, its rank and the person's collections. The screen itself is PostView.
export default async function VideoDetailPage(props: PageProps<"/outlier/video/[id]">) {
  const { id } = await props.params;
  const [detail, collections] = await Promise.all([getPostDetail(id), getCollections()]);
  if (!detail) notFound();

  const { post, creator, rank, outOf, row } = detail;
  return <PostView post={post} creator={creator} rank={rank} outOf={outOf} row={row} collections={collections} />;
}
