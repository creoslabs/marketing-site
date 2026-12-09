import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain, Button, PageHeader } from "@/components/app/ui";
import { LibraryGrid, type LibraryRow } from "@/app/signal/library-grid";
import { SignalFrame } from "../signal-frame";
import { FIXTURE_CAMPAIGNS, FIXTURE_CLIENTS, fixtureAssets } from "../signal-fixture";

export const metadata: Metadata = { title: "Library fixture", robots: { index: false, follow: false } };

// The Creative library on synthetic data, inside the real shell, with no session or database. Development only: 404 in production.
export default function LibraryFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  const assets = fixtureAssets().filter((a) => a.clientId === "c1");
  const byId = new Map(assets.map((a) => [a.id, a]));
  const children = new Map<string, number>();
  for (const a of assets) if (a.revisionOf) children.set(a.revisionOf, (children.get(a.revisionOf) ?? 0) + 1);
  const rows: LibraryRow[] = assets.map((asset) => {
    const parent = asset.revisionOf ? byId.get(asset.revisionOf) : undefined;
    return {
      asset,
      revisionOf: parent ? { id: parent.id, title: parent.filename, scoreDelta: Math.round(asset.score) - Math.round(parent.score) } : null,
      revisionCount: children.get(asset.id) ?? 0,
    };
  });
  const needsRevision = assets.filter((a) => Math.round(a.score) < 70).length;
  return (
    <SignalFrame>
      <AppMain>
        <PageHeader
          line1="Creative library"
          sub={`Client A · ${assets.length} creatives · ${needsRevision} need${needsRevision === 1 ? "s" : ""} revision`}
          actions={
            <Button variant="primary" icon="upload" href="/qa/analyze">
              Analyse creative
            </Button>
          }
        />
        <LibraryGrid rows={rows} clientNames={Object.fromEntries(FIXTURE_CLIENTS.map((c) => [c.id, c.name]))} campaigns={FIXTURE_CAMPAIGNS} canExport canUpload canEdit canApprove />
      </AppMain>
    </SignalFrame>
  );
}
