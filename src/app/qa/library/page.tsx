import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain } from "@/components/app/ui";
import { LibraryHead, LibraryView } from "@/app/signal/library-view";
import l from "@/app/signal/library-view.module.css";
import { SignalFrame } from "../signal-frame";
import { FIXTURE_CLIENTS, fixtureAssets } from "../signal-fixture";

export const metadata: Metadata = { title: "Library fixture", robots: { index: false, follow: false } };

// The Creative library on synthetic data, inside the real shell, with no session or database. Development only: 404 in production.
export default function LibraryFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  const assets = fixtureAssets().filter((a) => a.clientId === "c1");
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
