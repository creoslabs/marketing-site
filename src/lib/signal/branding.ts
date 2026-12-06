import { createAdminClient } from "@/lib/supabase/admin";
import type { ReportBrand } from "./report-data";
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

// What goes in a report's header for this asset: the agency's logo and name,
// and the client it was prepared for. Only for an asset that sits in the
// caller's own workspace (anything else gets the plain Signal header), and only
// when there is something to show — a workspace nobody has branded or named
// yet, with no client, just gets the ordinary report.
export async function getReportBrand(assetId: string | undefined, org: OrgSummary | null): Promise<ReportBrand | undefined> {
  if (!org || !assetId) return undefined;
  try {
    const admin = createAdminClient();
    const { data: asset } = await admin.from("signal_assets").select("org_id, client_id").eq("id", assetId).maybeSingle();
    if (!asset || asset.org_id !== org.id) return undefined;

    let clientName: string | null = null;
    if (asset.client_id) {
      const { data: client } = await admin.from("signal_clients").select("name").eq("id", asset.client_id).eq("org_id", org.id).maybeSingle();
      clientName = client?.name ?? null;
    }

    const unnamed = org.name === DEFAULT_WORKSPACE_NAME;
    if (unnamed && !org.logoPath && !clientName) return undefined;

    return { agencyName: unnamed ? "Signal" : org.name, logoDataUrl: await logoDataUrl(org.logoPath), clientName };
  } catch {
    return undefined;
  }
}
