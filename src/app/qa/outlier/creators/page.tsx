import type { Metadata } from "next";
import { CreatorsTable } from "@/app/outlier/creators/creators-table";
import { OutlierFrame } from "../../outlier-frame";
import { FIXTURE_CREATORS } from "../../outlier-fixture";

export const metadata: Metadata = { title: "Outlier Creators fixture", robots: { index: false, follow: false } };

// Outlier Creators on synthetic data inside the real shell. `?state=empty` shows the empty watchlist. Development only: 404 in production.
export default async function OutlierCreatorsFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  return (
    <OutlierFrame>
      <CreatorsTable creators={state === "empty" ? [] : FIXTURE_CREATORS} />
    </OutlierFrame>
  );
}
