import type { Metadata } from "next";
import Link from "next/link";
import { getSharedAssetDetail } from "@/app/signal/live-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveShare } from "@/lib/signal/shares";
import { signedLogoUrl } from "@/lib/signal/org";
import { DEFAULT_WORKSPACE_NAME } from "@/lib/signal/roles";
import { BrandLockup } from "@/components/brand";
import type { StaticFinding, VideoFinding } from "@/app/signal/data";
import { SharedReport } from "./shared-report";

// Public: not under /signal, so the sign-in proxy never touches it, and the
// token in the URL is the only thing that grants access. Nothing here is ever
// indexed, and it is never cached — a link switched off must stop working at
// once.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Creative report",
  robots: { index: false, follow: false, nocache: true },
};

// The same page for a link that never existed, was switched off, or has
// expired — a visitor can't tell which tokens were ever real.
function Unavailable() {
  return (
    <div className="ws" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div style={{ maxWidth: 420, textAlign: "center", display: "flex", flexDirection: "column", gap: 14, alignItems: "center" }}>
        <Link href="/" aria-label="Creos Labs home" style={{ display: "flex" }}>
          <BrandLockup height={22} />
        </Link>
        <h1 style={{ margin: "12px 0 0", fontSize: 28, letterSpacing: "-0.02em" }}>This report is no longer available</h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>The link may have expired or been switched off. Ask whoever sent it for a new one.</p>
      </div>
    </div>
  );
}

export default async function SharedReportPage(props: PageProps<"/share/signal/[token]">) {
  const { token } = await props.params;
  const resolved = await resolveShare(token);
  if (!resolved) return <Unavailable />;

  const detail = await getSharedAssetDetail(resolved.assetId);
  if (!detail) return <Unavailable />;

  // Whose report this is: the workspace's name and logo, and the client it was
  // made for. Read here, on the server, so only these few fields leave it.
  const admin = createAdminClient();
  const [{ data: org }, { data: client }] = await Promise.all([
    resolved.orgId ? admin.from("organisations").select("name, logo_path").eq("id", resolved.orgId).maybeSingle() : Promise.resolve({ data: null }),
    detail.asset.clientId ? admin.from("signal_clients").select("name").eq("id", detail.asset.clientId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const agencyName = org?.name && org.name !== DEFAULT_WORKSPACE_NAME ? org.name : "Signal";
  const logoUrl = await signedLogoUrl(org?.logo_path ?? null);

  return (
    <SharedReport
      brand={{ agencyName, logoUrl, clientName: client?.name ?? null }}
      asset={detail.asset}
      criteria={detail.criteria}
      platformScores={detail.platformScores}
      findings={detail.findings as VideoFinding[] | StaticFinding[]}
      topFix={detail.topFix}
      frames={detail.frames}
      assetUrl={detail.assetUrl}
      durationSeconds={detail.durationSeconds}
      beats={detail.beats}
      momentum={detail.momentum}
      fixPlan={detail.fixPlan}
    />
  );
}
