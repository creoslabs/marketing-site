import type { ResolvedBrand } from "@/app/signal/report-branding";
import type { AssetDetail } from "@/app/signal/live-data";
import { carouselFixture, v3VideoFixture, videoFixture } from "../report/fixture";

// Synthetic report variants for rendering real PDFs (the dev route and the render test). Nothing here is a real analysis.
export const BRANDS: Record<string, ResolvedBrand> = {
  signal: { mode: "signal", displayName: "Signal", logoDataUrl: null, clientName: "Northline Studio", clientLogoDataUrl: null, accent: "#f2dd55", footer: "Prepared with Signal", contact: null, showSignal: true, poweredBy: false } as ResolvedBrand,
  co: { mode: "co_branded", displayName: "Brightside Agency", logoDataUrl: null, clientName: "Northline Studio", clientLogoDataUrl: null, accent: "#3b6cf6", footer: "Brightside Agency · Powered by Signal", contact: "hello@brightside.example", showSignal: true, poweredBy: true } as ResolvedBrand,
  white: { mode: "white_label", displayName: "Brightside Agency", logoDataUrl: null, clientName: "Northline Studio", clientLogoDataUrl: null, accent: "#3b6cf6", footer: "Brightside Agency", contact: "hello@brightside.example", showSignal: false, poweredBy: false } as ResolvedBrand,
};

export function variant(v: string): AssetDetail {
  if (v === "v3") return v3VideoFixture({ placements: ["Facebook & Instagram Reels", "TikTok", "Facebook & Instagram Feed"] });
  if (v === "carousel") return carouselFixture();
  const base = videoFixture({ placements: ["YouTube In-Stream", "YouTube In-Feed"] });
  if (v === "static") return { ...base, asset: { ...base.asset, format: "static", durationSeconds: null, duration: undefined }, durationSeconds: undefined, findings: [], beats: [], momentum: [], frames: undefined, assetUrl: base.frames?.[2]?.url ?? null };
  if (v === "long") {
    const many = Array.from({ length: 3 }, (_, k) => base.recommendations.map((r) => ({ ...r, id: `${r.id}-${k}`, summary: `${r.summary} ${"The same evidence applies across the placements it was assessed for, and the instruction stays the same. ".repeat(2)}` }))).flat();
    return { ...base, asset: { ...base.asset, displayName: "HiSmile-style Fixture · Teeth whitening kit · Final paid social master export v12 2949559188722495" }, recommendations: many };
  }
  if (v === "limited") return { ...base, completeness: { state: "limited", scored: true, coverage: 0.68, strategyCoverage: 0.6, platformCoverage: 0.8, strategy: { assessed: 4, applicable: 7 }, reasons: [{ code: "limited_coverage", text: "68% of the readiness weight that applies could be assessed." }], missing: [], recoverable: false, version: "1" } };
  return base;
}

