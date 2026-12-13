import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain } from "@/components/app/ui";
import { LibraryHead, LibraryView } from "@/app/signal/library-view";
import l from "@/app/signal/library-view.module.css";
import { SignalFrame } from "../signal-frame";
import { FIXTURE_CLIENTS, fixtureAssets } from "../signal-fixture";

export const metadata: Metadata = { title: "Library fixture", robots: { index: false, follow: false } };

// The Creative library on synthetic data, inside the real shell, with no session or database. Development only: 404 in production.
// `?carousel=1` adds a carousel to the list, so its card and the format filter can be seen.
export default async function LibraryFixture({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { carousel, example } = await searchParams;
  // `?example=1` names the made-up creatives "Example ...", for the screenshots on the public site.
  const base = fixtureAssets().filter((a) => a.clientId === "c1").map((a) => {
    if (example !== "1") return a;
    // The public pictures show work with something left to do, so no asset in them is listed as ready.
    const score = a.score >= 85 ? a.score - 12 : a.score;
    return { ...a, filename: a.filename.replace(/^Fixture/, "Example"), score, strategicScore: Math.round(score - 2), technicalScore: Math.round(Math.min(100, score + 3)) };
  });
  const assets = carousel === "1" ? [{ ...base.find((a) => a.id === "fx-5")!, id: "fx-carousel", filename: "Fixture carousel 4 slides", format: "carousel" as const, slideCount: 4, score: 81, platforms: ["Meta Feed" as const] }, ...base] : base;
  return (
    <SignalFrame>
      <AppMain>
        <div className={l.page} data-appbar="inset">
          <LibraryHead canUpload analyseHref="/qa/analyze" />
          <LibraryView rows={assets.map((asset) => ({ asset }))} clientNames={Object.fromEntries(FIXTURE_CLIENTS.map((c) => [c.id, c.name]))} />
        </div>
      </AppMain>
    </SignalFrame>
  );
}
