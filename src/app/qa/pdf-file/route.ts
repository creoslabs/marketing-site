import { notFound } from "next/navigation";
import { benchmarkOf } from "@/lib/signal/report-facts";
import { buildReportModel } from "@/lib/signal/report-data";
import { renderFigmaReportHtml } from "@/lib/signal/report-html-figma";
import { htmlToPdf } from "@/lib/signal/report-pdf-render";
import { BRANDS, variant } from "./variants";

// A real PDF from a synthetic analysis, through the same model, template and headless Chrome as the export route, so the printed file
// itself can be inspected. Development only: 404 in production. Nothing here is a real analysis.
//   ?variant=video | v3 | carousel | static | long | limited      ?brand=signal | co | white      ?evidence=0 without frames and findings
//   ?html=1 returns the HTML instead
export async function GET(request: Request) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = new URL(request.url).searchParams;
  const detail = variant(q.get("variant") ?? "video");
  const model = await buildReportModel({ detail, brand: BRANDS[q.get("brand") ?? "signal"] ?? BRANDS.signal, notes: null, comparison: q.get("variant") === "limited" ? { median: 70, percentile: 80, peers: 6, benchmark: benchmarkOf(80, [91, 84, 80, 70, 66, 61, 55], detail.asset.format) } : { median: 70, percentile: 74, peers: 6, benchmark: benchmarkOf(74, [88, 81, 74, 74, 66, 60, 52], detail.asset.format) }, options: { reportType: "client", theme: "light", includeEvidence: q.get("evidence") !== "0" } });
  const html = renderFigmaReportHtml(model);
  if (q.get("html") === "1") return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  const pdf = await htmlToPdf(html);
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf" } });
}
