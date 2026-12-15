import { ELIGIBILITY_COLUMNS, eligibilityFactsFromRow, resolveEligibility, type EligibilityRow } from "@/lib/signal/completeness";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { csvResponse } from "@/lib/integrations/csv";
import { requireOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { PLATFORM_LABEL, type Platform } from "@/app/signal/data";
import { brandForOrg, logoDataUrl } from "@/lib/signal/branding";
import { isReportMode } from "@/app/signal/report-branding";
import { rankRound, roundCsv, roundHtml, type UnrankedRow } from "@/lib/signal/round-export";
import { htmlToPdf } from "@/lib/signal/report-pdf-render";
import { publicError } from "@/lib/signal/public-error";

// Headless Chromium launch + page render can run past Vercel's default 10s.
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_ASSETS = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AssetRow = {
  id: string;
  filename: string;
  format: "video" | "static" | "carousel";
  platforms: Platform[] | null;
  score: number | null;
  created_at: string;
  user_id: string;
  org_id?: string | null;
  client_id?: string | null;
  campaign?: string | null;
  top_fix_title: string | null;
};

// A ranked summary of a set of assets as a spreadsheet or a PDF. The ids come
// from whatever the library was showing; each one is checked against the
// caller's own workspace here, so a made-up or foreign id is simply left out.
export async function GET(request: Request) {
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  if (!can.share(auth.role)) return NextResponse.json({ error: "You can't export reports." }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") === "pdf" ? "pdf" : "csv";
  const ids = (searchParams.get("ids") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => UUID.test(id))
    .slice(0, MAX_ASSETS);
  if (ids.length === 0) return NextResponse.json({ error: "Nothing to export." }, { status: 400 });

  const admin = createAdminClient();
  // The client and campaign columns come from migration 0024; before it, the
  // first query errors and the original columns are used.
  const base = "id, filename, format, platforms, score, created_at, user_id, top_fix_title";
  let { data: assets, error } = await admin.from("signal_assets").select(`${base}, org_id, client_id, campaign, ${ELIGIBILITY_COLUMNS}`).in("id", ids).eq("status", "done").returns<AssetRow[]>();
  if (error) ({ data: assets, error } = await admin.from("signal_assets").select(base).in("id", ids).eq("status", "done").returns<AssetRow[]>());
  if (error || !assets) return NextResponse.json({ error: "Couldn't load those assets." }, { status: 500 });

  const inWorkspace = assets.filter((a) => (auth.org ? a.org_id === auth.org.id : a.user_id === auth.user.id));
  if (inWorkspace.length === 0) return NextResponse.json({ error: "Nothing to export." }, { status: 404 });

  const assetIds = inWorkspace.map((a) => a.id);
  const [{ data: criteriaRows }, { data: clientRows }] = await Promise.all([
    admin.from("signal_criteria").select("asset_id, name, verdict").in("asset_id", assetIds).returns<{ asset_id: string; name: string; verdict: "pass" | "partial" | "fail" }[]>(),
    auth.org ? admin.from("signal_clients").select("id, name").eq("org_id", auth.org.id).returns<{ id: string; name: string }[]>() : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);
  const clientName = new Map((clientRows ?? []).map((c) => [c.id, c.name]));
  const counts = new Map<string, { pass: number; partial: number; fail: number }>();
  for (const row of criteriaRows ?? []) {
    // Older analyses stored these two as scored criteria. They are technical
    // facts now, reported separately, so they don't count towards the summary.
    if (row.name === "Aspect ratio" || row.name === "Resolution") continue;
    const c = counts.get(row.asset_id) ?? { pass: 0, partial: 0, fail: 0 };
    c[row.verdict] += 1;
    counts.set(row.asset_id, c);
  }

  const unranked: UnrankedRow[] = inWorkspace.map((a) => {
    const c = counts.get(a.id) ?? { pass: 0, partial: 0, fail: 0 };
    return {
      filename: a.filename,
      clientName: a.client_id ? (clientName.get(a.client_id) ?? null) : null,
      campaign: a.campaign ?? null,
      format: a.format,
      platforms: (a.platforms && a.platforms.length > 0 ? a.platforms : (["Meta"] as Platform[])).map((p) => PLATFORM_LABEL[p]).join(" + "),
      // The one eligibility decision (lib/signal/completeness.ts): no number, and no rank, for an analysis that does not carry a score.
      score: typeof a.score === "number" && resolveEligibility(eligibilityFactsFromRow(a as EligibilityRow)).scored ? Math.round(a.score) : null,
      pass: c.pass,
      partial: c.partial,
      fail: c.fail,
      topFix: a.top_fix_title ?? "",
      uploaded: a.created_at.slice(0, 10),
    };
  });
  const rows = rankRound(unranked);
  const today = new Date().toISOString().slice(0, 10);

  if (format === "csv") return csvResponse(`signal-round-${today}.csv`, roundCsv(rows));

  // PDF: titled and branded for the one client or campaign it covers, if it
  // covers just one.
  const clients = [...new Set(rows.map((r) => r.clientName).filter((n): n is string => Boolean(n)))];
  const campaigns = [...new Set(rows.map((r) => r.campaign).filter((n): n is string => Boolean(n)))];
  const title = [clients.length === 1 ? clients[0] : null, campaigns.length === 1 ? campaigns[0] : null].filter(Boolean).join(" — ") || "Creative round";
  // Branded as the workspace has chosen (or as asked), within what its plan
  // includes. The client is shown only when the round covers just one.
  const requestedMode = searchParams.get("mode");
  const soleClientId = clients.length === 1 ? inWorkspace.find((a) => a.client_id && clientName.get(a.client_id) === clients[0])?.client_id ?? null : null;
  let clientLogo: string | null = null;
  if (soleClientId && auth.org) {
    const { data: logoRow } = await admin.from("signal_clients").select("logo_path").eq("id", soleClientId).eq("org_id", auth.org.id).maybeSingle();
    clientLogo = await logoDataUrl(logoRow?.logo_path ?? null);
  }
  const brand = await brandForOrg({
    org: auth.org,
    requested: isReportMode(requestedMode) ? requestedMode : null,
    client: { name: clients.length === 1 ? clients[0] : null, logoDataUrl: clientLogo },
  });

  try {
    const pdf = await htmlToPdf(roundHtml({ rows, brand, title, generatedOn: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) }));
    return new NextResponse(new Uint8Array(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${brand.showSignal ? "signal-" : ""}round-${today}.pdf"`, "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't generate the export. Try again in a moment.", "export") }, { status: 500 });
  }
}
