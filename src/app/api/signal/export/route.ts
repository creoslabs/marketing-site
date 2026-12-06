import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { csvResponse } from "@/lib/integrations/csv";
import { requireOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { PLATFORM_LABEL, type Platform } from "@/app/signal/data";
import { logoDataUrl } from "@/lib/signal/branding";
import { rankRound, roundCsv, roundHtml, type UnrankedRow } from "@/lib/signal/round-export";
import { htmlToPdf } from "@/lib/signal/report-pdf-render";
import { DEFAULT_WORKSPACE_NAME } from "@/lib/signal/roles";

// Headless Chromium launch + page render can run past Vercel's default 10s.
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_ASSETS = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AssetRow = {
  id: string;
  filename: string;
  format: "video" | "static";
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
  let { data: assets, error } = await admin.from("signal_assets").select(`${base}, org_id, client_id, campaign`).in("id", ids).eq("status", "done").returns<AssetRow[]>();
  if (error) ({ data: assets, error } = await admin.from("signal_assets").select(base).in("id", ids).eq("status", "done").returns<AssetRow[]>());
  if (error || !assets) return NextResponse.json({ error: "Couldn't load those assets." }, { status: 500 });

  const inWorkspace = assets.filter((a) => (auth.org ? a.org_id === auth.org.id : a.user_id === auth.user.id));
  if (inWorkspace.length === 0) return NextResponse.json({ error: "Nothing to export." }, { status: 404 });

  const assetIds = inWorkspace.map((a) => a.id);
  const [{ data: criteriaRows }, { data: clientRows }] = await Promise.all([
    admin.from("signal_criteria").select("asset_id, verdict").in("asset_id", assetIds).returns<{ asset_id: string; verdict: "pass" | "partial" | "fail" }[]>(),
    auth.org ? admin.from("signal_clients").select("id, name").eq("org_id", auth.org.id).returns<{ id: string; name: string }[]>() : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);
  const clientName = new Map((clientRows ?? []).map((c) => [c.id, c.name]));
  const counts = new Map<string, { pass: number; partial: number; fail: number }>();
  for (const row of criteriaRows ?? []) {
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
      score: Math.round(a.score ?? 0),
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
  const unnamed = !auth.org || auth.org.name === DEFAULT_WORKSPACE_NAME;
  const brand =
    auth.org && (!unnamed || auth.org.logoPath || clients.length === 1)
      ? { agencyName: unnamed ? "Signal" : auth.org.name, logoDataUrl: await logoDataUrl(auth.org.logoPath), clientName: clients.length === 1 ? clients[0] : null }
      : undefined;

  try {
    const pdf = await htmlToPdf(roundHtml({ rows, brand, title, generatedOn: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) }));
    return new NextResponse(new Uint8Array(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="signal-round-${today}.pdf"`, "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Couldn't generate the PDF." }, { status: 500 });
  }
}
