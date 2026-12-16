import { NextResponse } from "next/server";
import { track } from "@/lib/analytics";
import { requireOrg } from "@/lib/signal/org";
import { resolveBrand } from "@/lib/signal/branding";
import { buildReportModel } from "@/lib/signal/report-data";
import { renderFigmaReportHtml } from "@/lib/signal/report-html-figma";
import { htmlToPdf } from "@/lib/signal/report-pdf-render";
import { benchmarkOf } from "@/lib/signal/report-facts";
import { comparablePeers, getAssetDetail, getFormatScores, medianOf, percentileWithin } from "@/app/signal/live-data";
import { hasEnoughPeers } from "@/app/signal/methodology";
import { pdfFilename } from "@/lib/signal/report-meta";
import { isDefaultOrgName } from "@/lib/signal/roles";
import { isReportMode } from "@/app/signal/report-branding";
import type { ReportOptions } from "@/lib/signal/report-data";

// Headless Chromium launch + page render can run past Vercel's default 10s.
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_NOTES = 2000;

// Builds the report PDF for one asset. Everything in it comes from the stored
// analysis, read with the caller's own access, plus two things the caller
// chooses: how it is branded (clamped to what the workspace's plan includes)
// and an optional note from the strategist. Nothing about the scoring is taken
// from the request, so the PDF can only say what the report says.
export async function POST(request: Request) {
  // Anyone who can see a report can export it, viewers included.
  const auth = await requireOrg("viewer");
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const assetId = typeof body?.assetId === "string" ? body.assetId : null;
  if (!assetId) return NextResponse.json({ error: "Missing asset." }, { status: 400 });
  const requested = isReportMode(body?.mode) ? body.mode : "signal";
  // Client report by default: concise and light. Technical is the full analysis.
  const options: ReportOptions = {
    reportType: body?.reportType === "technical" ? "technical" : "client",
    theme: body?.theme === "dark" ? "dark" : "light",
    includeEvidence: body?.includeEvidence !== false,
  };
  const notes =
    typeof body?.notes === "string"
      ?  
        body.notes.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, MAX_NOTES) || null
      : null;

  try {
    // Read with the caller's session, so workspace access rules apply.
    const detail = await getAssetDetail(assetId);
    if (!detail) return NextResponse.json({ error: "That report isn't available." }, { status: 404 });
    // An analysis that could not be scored never becomes a client-ready report with a verdict (lib/signal/completeness.ts).
    if (detail.completeness && !detail.completeness.scored) {
      return NextResponse.json({ error: "This analysis is incomplete, so there is no readiness report to export. Retry the analysis from its report first." }, { status: 409 });
    }

    // The detailed technical report is part of Agency and above. The dialog hides
    // it for other accounts, and this refuses it for anyone who asks directly.
    if (options.reportType === "technical" && !detail.access.technicalPdf) {
      return NextResponse.json({ error: `The detailed technical report is included with Signal ${detail.access.upgradeTo ?? "Agency"}.` }, { status: 403 });
    }

    const scores = await getFormatScores();
    const same = comparablePeers(scores, { clientId: detail.asset.clientId, methodologyVersion: detail.asset.methodologyVersion, objective: detail.asset.objective ?? null, platforms: detail.asset.platforms }).filter((a) => a.format === detail.asset.format);
    // Benchmarking against peers is part of the advanced benchmarking entitlement.
    // No benchmark for an analysis that could not be scored (lib/signal/completeness.ts).
    const own = detail.asset.score;
    // The ranking sentence is the report's own (report-facts.ts benchmarkOf), including "not ranked" for a group too small to rank.
    const comparison = detail.access.advancedBenchmarking && own !== null
      ? { median: medianOf(same.map((a) => a.score)), percentile: hasEnoughPeers(same.length - 1) ? percentileWithin(own, detail.asset.format, same) : null, peers: same.length - 1, benchmark: benchmarkOf(own, same.map((a) => a.score), detail.asset.format) }
      : null;

    const brand = await resolveBrand({ assetId, org: auth.org, requested });
    const model = await buildReportModel({ detail, brand, notes, comparison, options });
    const pdf = await htmlToPdf(renderFigmaReportHtml(model));

    track({ event: "pdf_exported", userId: auth.user.id, orgId: auth.org?.id ?? null, email: auth.user.email ?? null, properties: { report_type: options.reportType, theme: options.theme, branding_mode: brand.mode, format: detail.asset.format } });
    // A white-labelled file shouldn't carry Signal's name even in its filename.
    // Named for the client, not the upload: the original filename is internal.
    const filename = pdfFilename({ clientName: brand.clientName, creativeName: detail.asset.displayName ?? null, agencyName: isDefaultOrgName(auth.org?.name ?? "") ? null : (auth.org?.name ?? null), showSignal: brand.showSignal, kind: options.reportType, filename: detail.asset.filename });
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not generate the PDF.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
