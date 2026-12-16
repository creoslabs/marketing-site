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

async function render(variantName: string, brandName: string, includeEvidence = true) {
  const { buildReportModel } = await import("./report-data");
  const { renderFigmaReportHtml } = await import("./report-html-figma");
  const { htmlToPdf } = await import("./report-pdf-render");
  const { BRANDS, variant } = await import("@/app/qa/pdf-file/variants");
  const model = await buildReportModel({ detail: variant(variantName), brand: BRANDS[brandName], notes: null, comparison: { median: 70, percentile: 74, peers: 6 }, options: { reportType: "client", theme: "light", includeEvidence } });
  const pdf = await htmlToPdf(renderFigmaReportHtml(model));
  mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `${variantName}-${brandName}${includeEvidence ? "" : "-noevidence"}.pdf`);
  writeFileSync(file, pdf);
  const pages = Number(/Pages:\s+(\d+)/.exec(execFileSync("pdfinfo", [file]).toString())?.[1] ?? 0);
  const text = (n: number) => execFileSync("pdftotext", ["-f", String(n), "-l", String(n), "-layout", file, "-"]).toString();
  return { file, pages, texts: Array.from({ length: pages }, (_, i) => text(i + 1)), model };
}

describe.skipIf(!run)("PDF export, rendered", () => {
  for (const [v, b] of [["video", "signal"], ["v3", "signal"], ["static", "signal"], ["carousel", "signal"], ["long", "signal"], ["limited", "signal"], ["video", "co"], ["video", "white"], ["cut", "signal"], ["static", "white"], ["static", "co"], ["static-ocr", "signal"], ["static-ocr", "white"], ["placements3", "signal"], ["placements6", "signal"]] as const) {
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
      // Each brand mode changes the file itself: the agency's name in the header, and "Powered by Signal" only when co-branded.
      if (b === "co") expect(all).toMatch(/Brightside Agency[\s\S]*Powered by Signal/);
      if (b === "white") expect(all).toMatch(/Brightside Agency/);
      if (b === "signal") expect(all).not.toMatch(/Brightside|Powered by Signal/);
      if (model.file.kind !== "video") expect(all).not.toMatch(/Attention timeline|midpoint edit/i);
      if (v === "limited") expect(all).toMatch(/Limited assessment/);
      // Every paragraph the client reads finishes: no ellipsis, and the summary never ends mid-word.
      expect(all).not.toMatch(/…/);
      // A summary is either finished or left out; it never repeats the readiness heading above it.
      if (model.exec.assessment) expect(model.exec.assessment).toMatch(/[.!?]$/);
      expect(model.exec.assessment.toLowerCase().startsWith(`${model.exec.tier.toLowerCase()}.`)).toBe(false);
      // Every placement that counts towards the score is on the summary page, however many there are.
      if (v === "v3") {
        const { renderFigmaReportHtml } = await import("./report-html-figma");
        const cats = renderFigmaReportHtml(model).match(/<div class="cat"><b>([^<]+)<\/b>/g) ?? [];
        expect(cats.length).toBe(model.bars.length);
        for (const p of ["Meta Reels", "TikTok", "Meta Feed"]) expect(cats.join(" ")).toContain(p);
      }
      // A priority change is given in full once: the summary points to it instead of repeating its edit. (The long and placements
      // fixtures repeat one change on purpose, so they are not checked.)
      for (const r of model.recs.filter((x) => !x.optional).slice(0, 3)) {
        const edit = r.edit.replace(/\s+/g, " ").slice(0, 60);
        if (edit.length > 30 && v !== "long" && !v.startsWith("placements")) expect(all.replace(/\s+/g, " ").split(edit).length - 1, r.title).toBeLessThanOrEqual(1);
      }
      // A long disclaimer is quoted whole, never cut mid-word (audit: "…a 2025 survey of 2,000 America").
      if (v === "static-ocr") {
        expect(all.replace(/\s+/g, " ")).toContain("2,000 Americans by Affordable Dentures & Implants. Results may vary");
        expect(all.replace(/\s+/g, " ")).not.toMatch(/2,000 America”/);
      }
      if (v === "cut") {
        expect(all.replace(/\s+/g, " ")).not.toMatch(/purchase d\b/);
        expect(model.exec.assessment).toMatch(/^The creator's reactions are genuine and the product is shown early\./);
        // The whole creative name is on the cover, across however many lines it needs.
        expect(all.replace(/\s+/g, " ")).toContain("Final master v14 809976442137003");
      }
    }, 120_000);
  }

  // "Include frames and findings" changes the document: off, there are no frame pictures, findings or evidence lines, and the
  // summary, the changes and the checks remain.
  for (const v of ["v3", "video", "static"] as const) {
    it(`${v}: frames and findings on and off produce different documents`, async () => {
      const on = await render(v, "signal", true);
      const off = await render(v, "signal", false);
      const onText = on.texts.join("\n");
      const offText = off.texts.join("\n");
      expect(offText).not.toBe(onText);
      expect(onText).toMatch(/Evidence:/);
      expect(offText).not.toMatch(/Evidence:/);
      expect(offText).not.toMatch(/Sampled frame at|Opening frame\./);
      expect(offText).toMatch(/What to change first/);
      expect(offText).toMatch(/Recommended changes/);
      expect(offText).toMatch(/Placement readiness/);
      expect(off.pages).toBeLessThanOrEqual(on.pages);
    }, 180_000);
  }

  // SIG-026: where the Technical section fits on one page, the "Safe areas & export details" card is printed on the Technical page, never
  // pushed alone onto a page of its own; where it cannot fit (six placements), the card starts the next page with the section's closing
  // notes and scoring method rather than alone. The production-shaped three-placement report takes 4 pages (it took 5).
  const pageOf = (texts: string[], re: RegExp) => texts.findIndex((t) => re.test(t));
  for (const v of ["video", "v3", "static", "carousel", "limited", "cut", "long", "placements3"] as const) {
    it(`${v}: the safe-areas card is on the Technical page`, async () => {
      const { texts } = await render(v, "signal");
      const technical = pageOf(texts, /Technical & platform checks/);
      expect(technical).toBeGreaterThan(0);
      expect(pageOf(texts, /Safe areas & export details/)).toBe(technical);
    }, 120_000);
  }
  it("placements3: four pages; placements6: the card is followed by the scoring method", async () => {
    expect((await render("placements3", "signal")).pages).toBe(4);
    const six = await render("placements6", "signal");
    const card = pageOf(six.texts, /Safe areas & export details/);
    expect(six.texts[card]).toMatch(/Scoring method v/);
  }, 180_000);
});
