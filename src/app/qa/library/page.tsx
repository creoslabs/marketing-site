import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain } from "@/components/app/ui";
import { LibraryHead, LibraryView } from "@/app/signal/library-view";
import l from "@/app/signal/library-view.module.css";
import { SignalFrame } from "../signal-frame";
import { QueueDemo } from "../queue-demo";
import { FIXTURE_CLIENTS, fixtureAssets } from "../signal-fixture";
import { parseLibraryFilter } from "@/lib/signal/library-filter";

export const metadata: Metadata = { title: "Library fixture", robots: { index: false, follow: false } };

// The Creative library on synthetic data, inside the real shell, with no session or database. Development only: 404 in production.
// `?carousel=1` adds a carousel to the list, so its card and the format filter can be seen. `?delete=admin` shows the Delete action on
// every creative, `?delete=member` only on the ones "you" uploaded (every other one). Without it, no actions (as for a viewer).
// `?incomplete=1` makes the second creative an analysis that could not be scored, so its card and list row can be seen.
// `?stale=1` marks the page as read long ago (as one restored from history), so its refresh on arrival can be tested.
// `?queue=running|done|failed` puts the header's upload indicator in that state.
export default async function LibraryFixture({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  const { carousel, example, delete: del, incomplete, stale, queue } = sp;
  // `?example=1` names the made-up creatives "Example ...", for the screenshots on the public site.
  const base = fixtureAssets().filter((a) => a.clientId === "c1").map((a) => {
    if (example !== "1") return a;
    // The public pictures show work with something left to do, so no asset in them is listed as ready.
    if (a.score === null) return { ...a, filename: a.filename.replace(/^Fixture/, "Example") };
    const score = a.score >= 85 ? a.score - 12 : a.score;
    return { ...a, filename: a.filename.replace(/^Fixture/, "Example"), score, strategicScore: Math.round(score - 2), technicalScore: Math.round(Math.min(100, score + 3)) };
  });
  const listed = carousel === "1" ? [{ ...base.find((a) => a.id === "fx-5")!, id: "fx-carousel", filename: "Fixture carousel 4 slides", format: "carousel" as const, slideCount: 4, score: 81, platforms: ["Meta Feed" as const] }, ...base] : base;
  const assets = incomplete === "1" ? listed.map((a, i) => (i === 1 ? { ...a, score: null, strategicScore: null, technicalScore: null, completeness: { state: "failed" as const, scored: false } } : a)) : listed;
  const deleter = del === "admin" ? { viewerId: "fx-you", any: true } : del === "member" ? { viewerId: "fx-you", any: false } : null;
  const rows = assets.map((asset, i) => ({ asset: { ...asset, uploadedBy: i % 2 === 0 ? "fx-you" : "fx-teammate" } }));
  return (
    <SignalFrame>
      {queue === "running" || queue === "done" || queue === "failed" ? <QueueDemo state={queue} /> : null}
      <AppMain>
        <div className={l.page} data-appbar="inset">
          <LibraryHead canUpload analyseHref="/qa/analyze" />
          {/* A made-up weakness index, so ?issue= can be seen filtering (fixture only). */}
          <LibraryView renderedAt={stale === "1" ? 1 : undefined} rows={rows} clientNames={Object.fromEntries(FIXTURE_CLIENTS.map((c) => [c.id, c.name]))} deleter={deleter} canRename initial={parseLibraryFilter(sp)} weaknesses={[{ label: "Placement safe zones", ids: rows.filter((_, i) => i % 2 === 0).map((r) => r.asset.id) }, { label: "Product and brand presence", ids: rows.slice(0, 2).map((r) => r.asset.id) }]} />
        </div>
      </AppMain>
    </SignalFrame>
  );
}
