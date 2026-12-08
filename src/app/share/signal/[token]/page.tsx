import type { Metadata } from "next";
import Link from "next/link";
import { getSharedAssetDetail } from "@/app/signal/live-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { signedLogoUrl } from "@/lib/signal/org";
import { unbrand } from "@/app/signal/report-branding";
import { brandForOrg } from "@/lib/signal/branding";
import { BrandLockup } from "@/components/brand";
import type { StaticFinding, VideoFinding } from "@/app/signal/data";
import { shareContext, chosenLogoPath, previewFor } from "@/lib/signal/share-context";
import { readableTitle } from "@/app/signal/presentation";
import { documentTitle, preparedBy, reportSubtitle } from "@/lib/signal/report-meta";
import { outputSummary } from "@/lib/signal/output-summary";
import { objectiveLabel } from "@/app/signal/methodology";
import { SharedReport } from "./shared-report";
import { isShareView } from "./share-view";

// Public: not under /signal, so the sign-in proxy never touches it, and the
// token in the URL is the only thing that grants access. Nothing here is ever
// indexed, and it is never cached — a link switched off must stop working at
// once.
export const dynamic = "force-dynamic";

const ROBOTS = { index: false, follow: false, nocache: true };

// The tab title, icon and link preview come from the workspace's own branding
// and privacy settings. A link that doesn't resolve says nothing about why.
// Previews are private unless the workspace opted in, and never carry a
// thumbnail of the creative.
export async function generateMetadata(props: PageProps<"/share/signal/[token]">): Promise<Metadata> {
  const { token } = await props.params;
  const ctx = await shareContext(token);
  if (!ctx) return { title: "Report unavailable", robots: ROBOTS, description: "A private report.", openGraph: { title: "Creative report", description: "A private report.", images: [] }, twitter: { card: "summary", title: "Creative report", description: "A private report.", images: [] } };
  const title = documentTitle(ctx.names);
  const preview = previewFor(ctx);
  const icon = `/share/signal/${token}/favicon`;
  // White-label never falls back to Creos Labs' icon: the route serves a neutral monogram instead.
  const useIcon = chosenLogoPath(ctx) !== null || ctx.mode === "white_label";
  const image = preview.image === "logo" ? [{ url: icon }] : [];
  return {
    title: { absolute: title },
    // Replaces the site-wide description, which names Creos Labs products.
    description: preview.description,
    robots: ROBOTS,
    ...(useIcon ? { icons: { icon, apple: icon, shortcut: icon } } : {}),
    // Replaces the site-wide card: no Creos Labs name, image or description.
    openGraph: { type: "website", title: preview.title, description: preview.description, siteName: ctx.mode === "white_label" ? (ctx.names.agencyName ?? undefined) : undefined, images: image },
    twitter: { card: "summary", title: preview.title, description: preview.description, images: image },
    alternates: { canonical: null },
  };
}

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
  const query = await props.searchParams;
  // How much of the report to open on. The viewer can switch it on the page; nothing here widens what the link already allows.
  const initialView = isShareView(query.view) ? query.view : "executive";
  const ctx = await shareContext(token);
  if (!ctx) return <Unavailable />;

  const detail = await getSharedAssetDetail(ctx.assetId);
  if (!detail) return <Unavailable />;

  // Whose report this is: the workspace's name and logo, and the client it was
  // made for, already read once for the tab title and link preview.
  const admin = createAdminClient();
  const { data: org } = ctx.orgId ? await admin.from("organisations").select("name, logo_path").eq("id", ctx.orgId).maybeSingle() : { data: null };
  // The workspace's own report branding decides what the page says about who
  // made it: white-label carries no Signal or Creos Labs text at all.
  const branded = await brandForOrg({
    org: ctx.orgId && org ? { id: ctx.orgId, name: org.name, logoPath: org.logo_path ?? null } : null,
    requested: null,
    client: { name: ctx.names.clientName, logoDataUrl: null },
  });
  const named = ctx.names.agencyName;
  const agencyName = branded.mode === "signal" ? (named ?? "Signal") : branded.displayName;
  // Signal-branded pages show the workspace's logo too, as before. A white-label
  // page shows the client's logo before the agency's.
  const logoUrl = branded.mode === "signal" || branded.logoDataUrl ? await signedLogoUrl(chosenLogoPath(ctx) ?? org?.logo_path ?? null) : null;
  const names = { ...ctx.names, creativeName: detail.asset.displayName ?? ctx.names.creativeName };

  return (
    <SharedReport
      brand={{ mode: branded.mode, agencyName, logoUrl, clientName: ctx.names.clientName, heading: documentTitle(names), subtitle: reportSubtitle(names, readableTitle(detail.asset.filename)), preparedBy: preparedBy({ agencyName: named ?? (branded.displayName || null), showSignal: branded.showSignal }), accent: branded.accent, footer: branded.footer, contact: branded.contact }}
      asset={detail.asset}
      silentFile={detail.silentFile}
      initialView={initialView}
      summary={outputSummary({ storedScore: detail.asset.score, assessments: detail.assessments, recommendations: detail.recommendations, creativeContext: detail.creativeContext, objective: detail.asset.objective ? objectiveLabel(detail.asset.objective) : null, testIdeas: detail.testIdeas })}
      creativeContext={detail.creativeContext}
      objectiveText={detail.asset.objective ? objectiveLabel(detail.asset.objective) : null}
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
      recommendations={branded.showSignal ? detail.recommendations : detail.recommendations.map((r) => ({ ...r, title: unbrand(r.title), issue: unbrand(r.issue), summary: unbrand(r.summary), benefit: unbrand(r.benefit), edit: unbrand(r.edit), actions: r.actions.map((a) => ({ ...a, text: unbrand(a.text) })), evidenceRefs: r.evidenceRefs.map((e) => ({ ...e, evidence: unbrand(e.evidence) })) }))}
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
