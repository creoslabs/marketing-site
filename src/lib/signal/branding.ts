import { allowedReportModes } from "@/lib/signal/entitlements";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clampMode, parsePrefs, POWERED_BY_FOOTER, SIGNAL_ACCENT, SIGNAL_FOOTER, isHexColour, type OrgPlan, type ReportMode, type ReportPrefs, type ResolvedBrand } from "@/app/signal/report-branding";
import { DEFAULT_WORKSPACE_NAME } from "./roles";
import type { OrgSummary } from "./org";

const MAX_LOGO_BYTES = 1_500_000;
const MIME_BY_EXT: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml" };

// The workspace logo as a data: URL, so the headless browser that renders the
// PDF never has to fetch anything over the network. Null if there is none or it
// can't be read — the report just falls back to the agency's name.
export async function logoDataUrl(logoPath: string | null): Promise<string | null> {
  if (!logoPath) return null;
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.storage.from("signal-assets").download(logoPath);
    if (error || !data || data.size > MAX_LOGO_BYTES) return null;
    const ext = logoPath.split(".").pop()?.toLowerCase() ?? "";
    const mime = MIME_BY_EXT[ext] ?? (data.type || "image/png");
    const bytes = Buffer.from(await data.arrayBuffer());
    return `data:${mime};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

// The workspace's plan and saved report preferences. Read separately from the
// workspace itself so a database that hasn't had migration 0025 yet just gets
// the defaults (Team plan, Signal branding) instead of an error.
export async function getReportSettings(orgId: string): Promise<{ plan: OrgPlan; prefs: ReportPrefs; allowedModes: ReportMode[] }> {
  try {
    const admin = createAdminClient();
    const [{ plan, entitlements }, { data, error }] = await Promise.all([
      getOrgEntitlements(orgId),
      admin.from("organisations").select("report_branding").eq("id", orgId).maybeSingle(),
    ]);
    const allowedModes = allowedReportModes(entitlements);
    if (error || !data) return { plan, prefs: parsePrefs(null), allowedModes };
    return { plan, prefs: parsePrefs(data.report_branding), allowedModes };
  } catch {
    return { plan: "brand", prefs: parsePrefs(null), allowedModes: ["signal"] };
  }
}

const SIGNAL_ONLY: ResolvedBrand = {
  mode: "signal",
  displayName: "Signal",
  logoDataUrl: null,
  clientName: null,
  clientLogoDataUrl: null,
  accent: SIGNAL_ACCENT,
  footer: SIGNAL_FOOTER,
  contact: null,
  showSignal: true,
  poweredBy: false,
};

// The plan clamps the requested mode; the agency's logo, colour and footer come
// from the workspace's saved preferences. In white-label mode nothing here
// mentions Signal or Creos Labs: with no footer set, the footer is the agency's
// own name.
export async function brandForOrg(args: {
  org: OrgSummary | null;
  requested: ReportMode | null;
  client: { name: string | null; logoDataUrl: string | null };
}): Promise<ResolvedBrand> {
  const { org, client } = args;
  const base = { ...SIGNAL_ONLY, clientName: client.name, clientLogoDataUrl: client.logoDataUrl };
  if (!org) return base;
  const { prefs, allowedModes } = await getReportSettings(org.id);
  // No explicit request: use whatever the workspace saved.
  const mode = clampMode(args.requested ?? prefs.mode, allowedModes);
  if (mode === "signal") return base;

  const unnamed = org.name === DEFAULT_WORKSPACE_NAME;
  const accent = isHexColour(prefs.accent) ? prefs.accent : SIGNAL_ACCENT;
  const logo = await logoDataUrl(org.logoPath);
  if (mode === "co_branded") {
    return { ...base, mode, displayName: unnamed ? "Signal" : org.name, logoDataUrl: logo, accent, footer: POWERED_BY_FOOTER, contact: prefs.contact, showSignal: true, poweredBy: true };
  }
  return { ...base, mode, displayName: unnamed ? "" : org.name, logoDataUrl: logo, accent, footer: prefs.footer ?? (unnamed ? "" : org.name), contact: prefs.contact, showSignal: false, poweredBy: false };
}

// A single asset's report brand. Only for an asset in the caller's own
// workspace: anything else gets plain Signal branding, never another
// workspace's logo or client.
export async function resolveBrand(args: { assetId: string; org: OrgSummary | null; requested: ReportMode }): Promise<ResolvedBrand> {
  const { assetId, org, requested } = args;
  if (!org) return SIGNAL_ONLY;
  try {
    const admin = createAdminClient();
    const { data: asset } = await admin.from("signal_assets").select("org_id, client_id").eq("id", assetId).maybeSingle();
    if (!asset || asset.org_id !== org.id) return SIGNAL_ONLY;

    let client = { name: null as string | null, logoDataUrl: null as string | null };
    if (asset.client_id) {
      const { data: row } = await admin.from("signal_clients").select("name, logo_path").eq("id", asset.client_id).eq("org_id", org.id).maybeSingle();
      client = { name: row?.name ?? null, logoDataUrl: await logoDataUrl(row?.logo_path ?? null) };
    }
    return await brandForOrg({ org, requested, client });
  } catch {
    return SIGNAL_ONLY;
  }
}
