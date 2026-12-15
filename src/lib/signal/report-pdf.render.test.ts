// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// Renders real PDFs through the export's own model, template and headless Chrome, then reads every page back with pdftotext. Slow and
// needs Chrome and poppler, so it runs only with RENDER_PDFS=1:  RENDER_PDFS=1 npx vitest run src/lib/signal/report-pdf.render.test.ts
// Files are written to docs/ui-qa/pdf for a person to look at as well.
vi.mock("server-only", () => ({}));

const run = process.env.RENDER_PDFS === "1";
const OUT = path.resolve(__dirname, "../../../docs/ui-qa/pdf");

async function render(variantName: string, brandName: string) {
  const { buildReportModel } = await import("./report-data");
  const { renderFigmaReportHtml } = await import("./report-html-figma");
  const { htmlToPdf } = await import("./report-pdf-render");
  const { BRANDS, variant } = await import("@/app/qa/pdf-file/variants");
  const model = await buildReportModel({ detail: variant(variantName), brand: BRANDS[brandName], notes: null, comparison: { median: 70, percentile: 74, peers: 6 }, options: { reportType: "client", theme: "light", includeEvidence: true } });
  const pdf = await htmlToPdf(renderFigmaReportHtml(model));
  mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `${variantName}-${brandName}.pdf`);
  writeFileSync(file, pdf);
  const pages = Number(/Pages:\s+(\d+)/.exec(execFileSync("pdfinfo", [file]).toString())?.[1] ?? 0);
  const text = (n: number) => execFileSync("pdftotext", ["-f", String(n), "-l", String(n), "-layout", file, "-"]).toString();
  return { file, pages, texts: Array.from({ length: pages }, (_, i) => text(i + 1)), model };
}

describe.skipIf(!run)("PDF export, rendered", () => {
  for (const [v, b] of [["video", "signal"], ["v3", "signal"], ["static", "signal"], ["carousel", "signal"], ["long", "signal"], ["limited", "signal"], ["video", "co"], ["video", "white"], ["cut", "signal"], ["static", "white"], ["static", "co"]] as const) {
    it(`${v} / ${b}: numbered from the real page count, no blank page, nothing cut`, async () => {
      const { pages, texts, model } = await render(v, b);
      expect(pages).toBeGreaterThanOrEqual(3);
      texts.forEach((t, i) => {
        // Every page carries content beyond its masthead and footer, and its footer says "NN / total".
        expect(t.replace(/\s+/g, " ").trim().length).toBeGreaterThan(120);
        expect(t).toContain(`${String(i + 1).padStart(2, "0")} / ${String(pages).padStart(2, "0")}`);
      });
      const all = texts.join("\n");
      // An optional refinement is never labelled as a high-impact correction.
      expect(all).not.toMatch(/HIGH IMPACT/);
      // No unavailable score printed as a zero.
      expect(all).not.toMatch(/\b0 \/ 100\b/);
      if (b === "white") expect(all).not.toMatch(/Signal|Creos/);
      if (model.file.kind !== "video") expect(all).not.toMatch(/Attention timeline|midpoint edit/i);
      if (v === "limited") expect(all).toMatch(/Limited assessment/);
      // Every paragraph the client reads finishes: no ellipsis, and the summary never ends mid-word.
      expect(all).not.toMatch(/…/);
      expect(model.exec.assessment).toMatch(/[.!?]$/);
      if (v === "cut") {
        expect(all.replace(/\s+/g, " ")).not.toMatch(/purchase d\b/);
        expect(model.exec.assessment).toMatch(/^The creator's reactions are genuine and the product is shown early\./);
        // The whole creative name is on the cover, across however many lines it needs.
        expect(all.replace(/\s+/g, " ")).toContain("Final master v14 809976442137003");
      }
    }, 120_000);
  }
});
