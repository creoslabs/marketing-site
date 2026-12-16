import type { ResolvedBrand } from "@/app/signal/report-branding";
import type { AssetDetail } from "@/app/signal/live-data";
import type { Platform } from "@/app/signal/data";
import { carouselFixture, v3VideoFixture, videoFixture } from "../report/fixture";

// Synthetic report variants for rendering real PDFs (the dev route and the render test). Nothing here is a real analysis.
// A made-up agency's logo, so co-branded and white-label exports are checked with a logo in place (sg-literal: fixture artwork only).
const AGENCY_LOGO = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxNjAiIGhlaWdodD0iNDAiIHZpZXdCb3g9IjAgMCAxNjAgNDAiPjxyZWN0IHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCIgcng9IjgiIGZpbGw9IiMzYjZjZjYiLz48dGV4dCB4PSIyMCIgeT0iMjciIGZvbnQtZmFtaWx5PSJBcmlhbCIgZm9udC1zaXplPSIxOCIgZm9udC13ZWlnaHQ9IjcwMCIgZmlsbD0iI2ZmZiIgdGV4dC1hbmNob3I9Im1pZGRsZSI+QkE8L3RleHQ+PHRleHQgeD0iNTIiIHk9IjI3IiBmb250LWZhbWlseT0iQXJpYWwiIGZvbnQtc2l6ZT0iMTYiIGZvbnQtd2VpZ2h0PSI3MDAiIGZpbGw9IiMxYTFhMWEiPkJyaWdodHNpZGU8L3RleHQ+PC9zdmc+";
export const BRANDS: Record<string, ResolvedBrand> = {
  signal: { mode: "signal", displayName: "Signal", logoDataUrl: null, clientName: "Northline Studio", clientLogoDataUrl: null, accent: "#f2dd55", footer: "Prepared with Signal", contact: null, showSignal: true, poweredBy: false } as ResolvedBrand,
  co: { mode: "co_branded", displayName: "Brightside Agency", logoDataUrl: AGENCY_LOGO, clientName: "Northline Studio", clientLogoDataUrl: null, accent: "#3b6cf6", footer: "Brightside Agency · Powered by Signal", contact: "hello@brightside.example", showSignal: true, poweredBy: true } as ResolvedBrand,
  white: { mode: "white_label", displayName: "Brightside Agency", logoDataUrl: AGENCY_LOGO, clientName: "Northline Studio", clientLogoDataUrl: null, accent: "#3b6cf6", footer: "Brightside Agency", contact: "hello@brightside.example", showSignal: false, poweredBy: false } as ResolvedBrand,
};

// The shape of the audited customer PDFs (SIG-026): a 9:16 video assessed for many placements, with changes tied to placements and two
// optional refinements, so the Technical page is laid out with a long readiness table. Synthetic, like every variant here.
const MANY: Platform[] = ["Facebook & Instagram Reels", "Facebook & Instagram Stories", "TikTok", "YouTube Shorts", "Snapchat", "Facebook & Instagram Feed"];
function manyPlacements(count: number, optional: number): AssetDetail {
  const base = v3VideoFixture({ placements: MANY.slice(0, count) });
  const perPlacement = base.recommendations.filter((r) => r.kind !== "technical").slice(0, 1).flatMap((r) =>
    base.assessments.map((a, k) => ({ ...r, id: `${r.id}-p${k}`, tier: 3 as const, placements: [a.platform], title: `${r.title} (${a.platform})` })),
  );
  const recs = [...base.recommendations, ...perPlacement];
  const tail = recs.length - optional;
  return { ...base, recommendations: recs.map((r, i) => (i >= tail ? { ...r, optional: true, type: "refinement" as const } : r)) };
}

export function variant(v: string): AssetDetail {
  if (v === "placements3") return manyPlacements(3, 2);
  if (v === "placements6") return manyPlacements(6, 2);
  if (v === "v3") return v3VideoFixture({ placements: ["Facebook & Instagram Reels", "TikTok", "Facebook & Instagram Feed"] });
  if (v === "carousel") return carouselFixture();
  const base = videoFixture({ placements: ["YouTube In-Stream", "YouTube In-Feed"] });
  // A still whose evidence quotes a long survey disclaimer and several lines of on-screen text, so the PDF is checked for whole quotations.
  if (v === "static-ocr") {
    const still = variant("static");
    const disclaimer = "*Based on a 2025 survey of 2,000 Americans by Affordable Dentures & Implants. Results may vary; individual experience differs. Use as directed.";
    const lines = ["Fresh breath that lasts all day", "Clinically formulated", "Shop now", "Free shipping over $50", disclaimer];
    return {
      ...still,
      recommendations: still.recommendations.map((r, i) => (i === 0 ? { ...r, summary: `The disclaimer “${disclaimer}” sits 19px from the bottom, inside the interface margin.`, evidenceRefs: [...lines.map((t) => ({ criterion: r.criteriaRaw[0] ?? "", label: "On-screen text", evidence: `On-screen text: “${t}”` })), ...r.evidenceRefs] } : r)),
    };
  }
  if (v === "static") return { ...base, asset: { ...base.asset, format: "static", durationSeconds: null, duration: undefined }, durationSeconds: undefined, findings: [], beats: [], momentum: [], frames: undefined, assetUrl: base.frames?.[2]?.url ?? null };
  if (v === "long") {
    const many = Array.from({ length: 3 }, (_, k) => base.recommendations.map((r) => ({ ...r, id: `${r.id}-${k}`, summary: `${r.summary} ${"The same evidence applies across the placements it was assessed for, and the instruction stays the same. ".repeat(2)}` }))).flat();
    return { ...base, asset: { ...base.asset, displayName: "HiSmile-style Fixture · Teeth whitening kit · Final paid social master export v12 2949559188722495" }, recommendations: many };
  }
  // A summary stored cut mid-word at a character limit (the audited "…support a purchase d"), a very long name, and several optional
  // refinements: the PDF must still finish every sentence and show the whole name.
  if (v === "cut") {
    const recs = base.recommendations.map((r, i) => (i >= base.recommendations.length - 2 ? { ...r, optional: true, type: "refinement" as const } : r));
    return { ...base, asset: { ...base.asset, displayName: "Teeth whitening kit · UGC reaction compilation · Paid social cutdown for Reels, Stories and Feed · Final master v14 809976442137003" }, exec: { ...base.exec, assessment: "The creator's reactions are genuine and the product is shown early. The offer and the proof points live only in speech, which leaves little to prompt or support a purchase d" }, recommendations: recs };
  }
  if (v === "limited") return { ...base, completeness: { state: "limited", scored: true, coverage: 0.68, strategyCoverage: 0.6, platformCoverage: 0.8, strategy: { assessed: 4, applicable: 7 }, reasons: [{ code: "limited_coverage", text: "68% of the readiness weight that applies could be assessed." }], missing: [], recoverable: false, version: "1" } };
  return base;
}

