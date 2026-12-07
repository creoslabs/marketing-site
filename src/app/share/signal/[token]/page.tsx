import type { Metadata } from "next";
import Link from "next/link";
import { getSharedAssetDetail } from "@/app/signal/live-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveShare } from "@/lib/signal/shares";
import { signedLogoUrl } from "@/lib/signal/org";
import { unbrand } from "@/app/signal/report-branding";
import { brandForOrg } from "@/lib/signal/branding";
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
  // The workspace's own report branding decides what the page says about who
  // made it: white-label carries no Signal or Creos Labs text at all.
  const branded = await brandForOrg({
    org: resolved.orgId && org ? { id: resolved.orgId, name: org.name, logoPath: org.logo_path ?? null } : null,
    requested: null,
    client: { name: client?.name ?? null, logoDataUrl: null },
  });
  const named = org?.name && org.name !== DEFAULT_WORKSPACE_NAME ? org.name : null;
  const agencyName = branded.mode === "signal" ? (named ?? "Signal") : branded.displayName;
  // Signal-branded pages show the workspace's logo too, as before.
  const logoUrl = branded.mode === "signal" || branded.logoDataUrl ? await signedLogoUrl(org?.logo_path ?? null) : null;

  return (
    <SharedReport
      brand={{ mode: branded.mode, agencyName, logoUrl, clientName: client?.name ?? null, accent: branded.accent, footer: branded.footer, contact: branded.contact }}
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
      access={detail.access}
          recommendations={detail.recommendations}
      assessments={
        branded.showSignal
          ? detail.assessments
          : detail.assessments.map((a) => ({
              ...a,
              strategic: a.strategic.map((r) => ({ ...r, evidence: unbrand(r.evidence) })),
              technical: a.technical.map((r) => ({ ...r, evidence: unbrand(r.evidence) })),
            }))
      }
      exec={
        branded.showSignal
          ? detail.exec
          : {
              ...detail.exec,
              assessment: unbrand(detail.exec.assessment),
              strengths: detail.exec.strengths.map((x) => ({ ...x, detail: unbrand(x.detail) })),
              priorities: detail.exec.priorities.map((x) => ({ ...x, detail: unbrand(x.detail) })),
            }
      }
    />
  );
}
