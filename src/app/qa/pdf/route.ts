import { notFound } from "next/navigation";
import { benchmarkOf } from "@/lib/signal/report-facts";
import { renderFigmaReportHtml } from "@/lib/signal/report-html-figma";
import { videoFixture } from "../report/fixture";
import type { ReportModel } from "@/lib/signal/report-data";

// The PDF's three pages as HTML, from the synthetic report (no session, database or browser needed to look at them). Development only.
// `?shape=1x1|4x5|9x16` re-shapes the creative picture, and `?stress=1` gives the report far more recommendations and placements than a
// page holds, so that nothing being cut off can be seen. `?example=1` names the made-up creative as an example.
export function GET(request: Request) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = new URL(request.url).searchParams;
  const live = videoFixture();
  const frames = (live.frames ?? []).map((f) => ({ t: f.t, dataUrl: f.url, flagged: false }));
  const model = {
    title: "Fixture testimonial 16x9",
    brand: { showSignal: true, logoDataUrl: null, displayName: "Signal", clientName: "Northline Studio" },
    exec: live.exec,
    platforms: (q.get("stress") === "1" ? [...live.assessments, ...live.assessments, ...live.assessments] : live.assessments).map((a) => ({ label: a.platform, readiness: a.readiness, assessment: a })),
    recs: q.get("stress") === "1" ? Array.from({ length: 4 }, (_, k) => live.recommendations.map((r) => ({ ...r, id: `${r.id}-${k}`, title: `${r.title} (${k + 1})` }))).flat() : live.recommendations,
    bars: [
      { label: "Best practice", score: 82, note: "9 / 13 checks" },
      { label: "Technical", score: 100, note: "All verified requirements met" },
    ],
    frames,
    hero: frames[0] ? { dataUrl: frames[0].dataUrl } : null,
    slides: [],
    cover: frames[0] ? { dataUrl: frames[0].dataUrl, ratio: ({ "1x1": 1, "4x5": 0.8, "9x16": 0.5625 } as Record<string, number>)[q.get("shape") ?? ""] ?? 16 / 9 } : null,
    file: { kind: "video", platforms: "YouTube In-Stream", summaryLine: "Video · 1:00 · 1920×1080 · 16:9", objective: "General best practices" },
    specsVerifiedOn: "2026-12-07",
    comparison: { median: 78, percentile: 82, peers: 6, benchmark: benchmarkOf(82, [91, 88, 82, 77, 70, 64, 58], "video") },
    fixChanges: live.fixPlan?.changes ?? [],
    techByPlatform: [{ label: "YouTube In-Stream", summary: "", rows: [{ name: "Minimum resolution", word: "Not verified", tone: "neutral", evidence: "1920×1080. The minimum could not be checked." }] }],
  } as unknown as ReportModel;
  return new Response(renderFigmaReportHtml(model), { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
