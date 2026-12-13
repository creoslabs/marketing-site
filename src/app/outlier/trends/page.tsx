import type { Metadata } from "next";
import { Suspense } from "react";
import { getHookStylePatterns } from "../live-data";
import { WorthRepurposing } from "./worth-repurposing";
import { TrendsView } from "./trends-view";
import { Skeleton } from "@/components/app/skeletons";

export const metadata: Metadata = {
  title: "Trends — Outlier",
  robots: { index: false, follow: false },
};

// Thin loader: fetches the ranked hook styles and hands them to the view. The "Worth repurposing" card streams in separately.
export default async function TrendsPage() {
  const patterns = await getHookStylePatterns();
  const top = patterns[0] ?? null;

  return (
    <TrendsView
      patterns={patterns}
      worthRepurposing={
        top ? (
          <Suspense fallback={<Skeleton style={{ height: 300, borderRadius: "var(--sg-radius-panel)" }} />}>
            <WorthRepurposing top={top} />
          </Suspense>
        ) : null
      }
    />
  );
}
