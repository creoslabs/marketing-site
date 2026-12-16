import type { Metadata } from "next";
import { cookies } from "next/headers";
import { THEME_COOKIE, savedTheme } from "@/components/app/theme-pref";
import { findingsForPage, getSharedAssetDetail } from "@/app/signal/live-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { signedLogoUrl } from "@/lib/signal/org";
import { SIGNAL_ACCENT, unbrand } from "@/app/signal/report-branding";
import { brandForOrg } from "@/lib/signal/branding";
import type { StaticFinding, VideoFinding } from "@/app/signal/data";
import { assetTitle } from "@/app/signal/presentation";
import { shareContext, chosenLogoPath, previewFor } from "@/lib/signal/share-context";
import { documentTitle, preparedBy } from "@/lib/signal/report-meta";
import { FigmaReport, type ReportTab } from "@/app/signal/report/[id]/figma-report";
import { AuthIntro, AuthShell } from "@/components/signal/auth";
import { ToastProvider } from "@/components/ws-toast";
import { ConfirmProvider } from "@/components/ws-confirm";
import { isShareView, type ShareView } from "./share-view";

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
    <AuthShell>
      <AuthIntro title="This report is no longer available" lede="The link may have expired or been switched off. Ask whoever sent it for a new one." />
    </AuthShell>
  );
}

// How much of the report is open when the page loads for each view the link was made with (executive: the overview, production: plus the
// creative review, comprehensive: every section). The viewer can open any section: a link never limits what the report holds.
const TAB_FOR_VIEW: Record<ShareView, ReportTab> = { executive: "overview", production: "creative", comprehensive: "platform" };

// White-label reports carry no Signal wording: rewrite every string in the data the page is given.
function deepUnbrand<T>(value: T): T {
  if (typeof value === "string") return unbrand(value) as unknown as T;
  if (Array.isArray(value)) return value.map(deepUnbrand) as unknown as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, deepUnbrand(v)])) as T;
  return value;
}

export default async function SharedReportPage(props: PageProps<"/share/signal/[token]">) {
  const { token } = await props.params;
  const query = await props.searchParams;
  // Which tab to open on, from the view the link was made with.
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
  const clean = <T,>(v: T): T => (branded.showSignal ? v : deepUnbrand(v));
  const isVideo = detail.asset.format === "video";
  // The page only ever shows the name the owner chose (or a readable form of the file name). The raw file name, the workspace and
  // the campaign are not sent to the browser at all, so they are not in the page source either.
  const shownName = assetTitle({ filename: detail.asset.filename, displayName: detail.asset.displayName ?? ctx.names.creativeName });

  return (
    // The report screen is the signed-in one, which reports what its controls did through toasts and asks before acting. This page
    // is outside the app's layout, so it brings those two providers itself; without them the page failed to render for everyone.
    <ToastProvider>
      <ConfirmProvider>
        <FigmaReport
          v3={clean(detail.v3 ?? null)}
          completeness={detail.completeness ?? null}
          availability={detail.availability ?? null}
          asset={{ ...detail.asset, filename: shownName, displayName: shownName, clientId: null, campaign: null }}
          assessments={clean(detail.assessments)}
          exec={clean(detail.exec)}
          recommendations={clean(detail.recommendations)}
          recStatus={{}}
          frames={isVideo ? detail.frames : undefined}
          durationSeconds={isVideo ? detail.durationSeconds : null}
          momentum={isVideo ? detail.momentum : undefined}
          findings={isVideo ? clean(findingsForPage(detail.findings as VideoFinding[])) : undefined}
          slides={detail.asset.format === "carousel" ? clean(detail.slides) : undefined}
          slideFindings={detail.asset.format === "carousel" ? clean(findingsForPage(detail.findings as StaticFinding[])) : undefined}
          // Never compared with the workspace's other work on a page a client sees.
          percentile={null}
          testIdeas={clean(detail.testIdeas)}
          assetUrl={detail.assetUrl}
          clientName={ctx.names.clientName}
          placementInfo={detail.placementInfo}
          shared={{
            agencyName,
            logoUrl,
            preparedBy: preparedBy({ agencyName: named ?? (branded.displayName || null), showSignal: branded.showSignal }),
            footer: branded.footer || null,
            contact: branded.contact || null,
            accent: branded.mode === "signal" || branded.accent.toLowerCase() === SIGNAL_ACCENT ? null : branded.accent,
            initialTab: TAB_FOR_VIEW[initialView],
            theme: savedTheme((await cookies()).get(THEME_COOKIE)?.value),
          }}
        />
      </ConfirmProvider>
    </ToastProvider>
  );
}
