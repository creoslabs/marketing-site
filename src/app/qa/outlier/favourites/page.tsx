import type { Metadata } from "next";
import { FavouritesGrid } from "@/app/outlier/favourites/favourites-grid";
import { OutlierFrame } from "../../outlier-frame";
import { FIXTURE_COLLECTIONS, FIXTURE_CREATORS, FIXTURE_POSTS } from "../../outlier-fixture";

export const metadata: Metadata = { title: "Outlier Favourites fixture", robots: { index: false, follow: false } };

// Favourites on synthetic data inside the real shell. `?state=empty` shows the no-favourites page. Development only: 404 in production.
export default async function OutlierFavouritesFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  const empty = state === "empty";
  return (
    <OutlierFrame>
      <FavouritesGrid posts={empty ? [] : FIXTURE_POSTS.filter((p) => p.favourite)} creators={FIXTURE_CREATORS} collections={empty ? [] : [...FIXTURE_COLLECTIONS, { id: "col3", name: "Workshop", postIds: [] }]} />
    </OutlierFrame>
  );
}
