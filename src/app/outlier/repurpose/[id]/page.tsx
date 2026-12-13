import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getRepurposeDetail, getCreators, getPostDetail } from "../../live-data";
import { RepurposeView } from "../repurpose-view";

export async function generateMetadata(props: PageProps<"/outlier/repurpose/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const detail = await getRepurposeDetail(id);
  return {
    title: detail ? `${detail.title} — Outlier` : "Repurpose — Outlier",
    robots: { index: false, follow: false },
  };
}

// Thin loader: the script, its source creator's handle and the source post's beats and word count. The screen itself is RepurposeView.
export default async function RepurposeDetailPage(props: PageProps<"/outlier/repurpose/[id]">) {
  const { id } = await props.params;
  const [detail, creators] = await Promise.all([getRepurposeDetail(id), getCreators()]);
  if (!detail) notFound();

  const creator = creators.find((c) => c.id === detail.creatorId);
  const sourceDetail = await getPostDetail(detail.postId);
  const sourceBeats = sourceDetail?.row.beats ?? [];
  const sourceWordCount = sourceDetail?.row.transcript?.reduce((sum, line) => sum + line.text.split(/\s+/).filter(Boolean).length, 0) ?? null;

  return <RepurposeView detail={detail} handle={creator?.handles[0]?.handle} sourceBeats={sourceBeats} sourceWordCount={sourceWordCount} />;
}
