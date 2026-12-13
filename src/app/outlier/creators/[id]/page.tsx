import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCreatorDetail, getHandleCadences } from "../../live-data";
import { CreatorView } from "./creator-view";

export async function generateMetadata(props: PageProps<"/outlier/creators/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const detail = await getCreatorDetail(id);
  return {
    title: detail ? `${detail.creator.displayName} — Outlier` : "Creator — Outlier",
    robots: { index: false, follow: false },
  };
}

// Thin loader: fetch the creator, their posts and each handle's pull cadence, then hand them to the view. `?platform=` picks the platform
// the figures, chart and posts are shown for.
export default async function CreatorDetailPage(props: PageProps<"/outlier/creators/[id]">) {
  const { id } = await props.params;
  const { platform } = await props.searchParams;
  const [detail, cadences] = await Promise.all([getCreatorDetail(id), getHandleCadences(id)]);
  if (!detail) notFound();

  return <CreatorView data={{ ...detail, cadences }} platform={Array.isArray(platform) ? platform[0] : platform} />;
}
