import type { Metadata } from "next";
import { RepurposeView } from "@/app/outlier/repurpose/repurpose-view";
import { OutlierFrame } from "../../outlier-frame";
import { FIXTURE_CREATORS, FIXTURE_REPURPOSE_SOURCE, fixtureRepurpose } from "../../outlier-fixture";

export const metadata: Metadata = { title: "Outlier repurposed script fixture", robots: { index: false, follow: false } };

// The repurposed script page on synthetic data inside the real shell. `?state=public` shows it shared (switch on, Copy link);
// `?state=nosource` shows the source post's structure gone and its creator no longer tracked. Development only: 404 in production.
export default async function OutlierRepurposeFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  const base = fixtureRepurpose();
  const detail = state === "public" ? { ...base, isPublic: true } : base;
  const noSource = state === "nosource";
  const handle = FIXTURE_CREATORS.find((c) => c.id === detail.creatorId)?.handles[0]?.handle;
  return (
    <OutlierFrame>
      <RepurposeView detail={detail} handle={noSource ? undefined : handle} sourceBeats={noSource ? [] : FIXTURE_REPURPOSE_SOURCE.beats} sourceWordCount={noSource ? null : FIXTURE_REPURPOSE_SOURCE.wordCount} />
    </OutlierFrame>
  );
}
