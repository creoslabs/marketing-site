import { cache } from "react";
import { headers } from "next/headers";
import { isLinkPreviewBot } from "@/lib/signal/preview-bots";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveShare } from "@/lib/signal/shares";
import { getReportSettings } from "@/lib/signal/branding";
import { clampMode, type ReportMode } from "@/app/signal/report-branding";
import { isDefaultOrgName } from "@/lib/signal/roles";
import { previewMeta, type LinkPreview, type PreviewMeta, type ReportNames } from "@/lib/signal/report-meta";

// What a shared link needs to say about itself before the report is loaded:
// the tab title, the favicon and the link preview. Small and cheap: a few
// short reads, never the analysis. Cached per request so the page, its
// metadata and its icon share one lookup.
export type ShareContext = {
  assetId: string;
  orgId: string | null;
  mode: ReportMode;
  linkPreview: LinkPreview;
  names: ReportNames;
  clientLogoPath: string | null;
  orgLogoPath: string | null;
};

const RASTER = /\.(png|jpe?g|webp)$/i;

async function build(token: string, count: boolean): Promise<ShareContext | null> {
  // A link preview drawn by a chat app or mail client is not the client reading the report, so it is not counted as a view.
  const viewer = count ? await headers().then((h) => h.get("user-agent")).catch(() => null) : null;
  const resolved = await resolveShare(token, { count: count && !isLinkPreviewBot(viewer) });
  if (!resolved) return null;
  const admin = createAdminClient();
  const asset = await admin.from("signal_assets").select("client_id, display_name").eq("id", resolved.assetId).maybeSingle();
  // Before migration 0034 there is no display_name: retry without it.
  const row = asset.error ? (await admin.from("signal_assets").select("client_id").eq("id", resolved.assetId).maybeSingle()).data : asset.data;
  const clientId = (row as { client_id?: string | null } | null)?.client_id ?? null;
  const creativeName = (row as { display_name?: string | null } | null)?.display_name ?? null;

  const [{ data: org }, { data: client }, settings] = await Promise.all([
    resolved.orgId ? admin.from("organisations").select("name, logo_path").eq("id", resolved.orgId).maybeSingle() : Promise.resolve({ data: null }),
    clientId ? admin.from("signal_clients").select("name, logo_path").eq("id", clientId).maybeSingle() : Promise.resolve({ data: null }),
    resolved.orgId ? getReportSettings(resolved.orgId) : Promise.resolve(null),
  ]);
  const mode = settings ? clampMode(settings.prefs.mode, settings.allowedModes) : "signal";
  const agencyName = org?.name && !isDefaultOrgName(org.name) ? org.name : null;
  return {
    assetId: resolved.assetId,
    orgId: resolved.orgId,
    mode,
    linkPreview: settings?.prefs.linkPreview ?? "private",
    names: { clientName: client?.name ?? null, creativeName, agencyName, showSignal: mode !== "white_label" },
    clientLogoPath: client?.logo_path ?? null,
    orgLogoPath: org?.logo_path ?? null,
  };
}

// For the page and its metadata: counts one view, once per request.
export const shareContext = cache((token: string) => build(token, true).catch(() => null));
// For the icon route: never counts.
export const peekShareContext = (token: string) => build(token, false).catch(() => null);

// The logo a tab or preview should show. The client's own first, then the
// agency's. In Signal mode with no logo at all the default site icon stays.
export function chosenLogoPath(ctx: ShareContext): string | null {
  return ctx.clientLogoPath ?? ctx.orgLogoPath;
}

export function previewFor(ctx: ShareContext): PreviewMeta {
  const logo = chosenLogoPath(ctx);
  return previewMeta(ctx.names, ctx.linkPreview, !!logo && RASTER.test(logo));
}
