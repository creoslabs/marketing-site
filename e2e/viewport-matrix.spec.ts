import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";

// Every main Signal surface at 22 window widths in both themes, measured in a real browser (audit 2026-12-16): no sideways scroll, no
// text wider than its box (a word that does not fit, as the verdict at 912), and every status badge on screen. Text shortened on
// purpose (an ellipsis) and content inside a scrolling container are not faults. Desktop project only: the width is set per check.
const WIDTHS = [320, 360, 375, 390, 393, 412, 430, 480, 600, 768, 820, 912, 960, 1024, 1100, 1180, 1280, 1366, 1440, 1536, 1728, 1920];
const SURFACES: { name: string; path: string; tabs?: string[]; view?: "grid" | "list"; select?: boolean }[] = [
  { name: "dashboard", path: "/qa/overview" },
  { name: "new-analysis", path: "/qa/analyze" },
  { name: "library-grid", path: "/qa/library?delete=admin&incomplete=1", view: "grid" },
  { name: "library-list", path: "/qa/library?delete=admin&incomplete=1", view: "list" },
  { name: "library-select-grid", path: "/qa/library?delete=admin&incomplete=1", view: "grid", select: true },
  { name: "library-select-list", path: "/qa/library?delete=admin&incomplete=1", view: "list", select: true },
  { name: "report", path: "/qa/report?method=3&placements=all&shell=1", tabs: ["Overview", "Creative", "Technical", "Platform"] },
  { name: "report-incomplete", path: "/qa/report?method=3&completeness=incomplete&shell=1", tabs: ["Overview", "Platform"] },
  { name: "compare", path: "/qa/compare" },
  { name: "insights", path: "/qa/insights?state=ready" },
];

async function problemsAt(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    const sideways = document.documentElement.scrollWidth - vw;
    const scrolls = (el: Element) => { for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) { const o = getComputedStyle(e).overflowX; if (o === "auto" || o === "scroll") return true; } return false; };
    const hidden = (el: Element) => { for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === "none" || s.visibility === "hidden" || e.getAttribute("aria-hidden") === "true" || e.hasAttribute("hidden")) return true; } return !!el.closest("details:not([open]) > :not(summary)"); };
    const name = (el: Element) => `${String((el as HTMLElement).className || el.tagName).replace(/[\w-]+-module__\w+__/g, "").slice(0, 28)} "${(el.textContent ?? "").trim().slice(0, 30)}"`;
    if (sideways > 0) {
      const widest = [...document.querySelectorAll("main *, header *")].filter((e) => !hidden(e) && !scrolls(e) && e.getBoundingClientRect().right > vw + 0.5).slice(-3).map(name);
      out.push(`page scrolls sideways by ${sideways}px (${widest.join("; ")})`);
    }
    for (const el of document.querySelectorAll("main *")) {
      if (el.childElementCount > 0 || !(el.textContent ?? "").trim() || hidden(el) || scrolls(el)) continue;
      // Chart labels (SVG text has no box of its own to overflow) and text for screen readers only (a deliberate 1px box) are not shown.
      if (el.closest("svg")) continue;
      const s = getComputedStyle(el);
      if (s.clip === "rect(0px, 0px, 0px, 0px)" || s.clipPath === "inset(50%)" || (s.position === "absolute" && el.clientWidth <= 1)) continue;
      if (s.textOverflow === "ellipsis" || s.display === "inline" || el.clientWidth === 0) continue;
      if (el.scrollWidth > el.clientWidth + 1) out.push(`text wider than its box by ${el.scrollWidth - el.clientWidth}px: ${name(el)}`);
    }
    for (const el of document.querySelectorAll('main [class*="Chip"], main [class*="pill"], main [class*="state"]')) {
      if (hidden(el) || scrolls(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > vw + 0.5 || r.left < -0.5)) out.push(`badge off screen: ${name(el)}`);
    }
    return [...new Set(out)];
  });
}

test.describe("every surface at every width, in both themes", () => {
  for (const surface of SURFACES) {
    test(surface.name, async ({ page }, info) => {
      test.skip(info.project.name !== "desktop", "the width is set per check");
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(surface.path, { waitUntil: "networkidle" });
      if (surface.view) await page.getByRole("button", { name: surface.view === "grid" ? "Grid view" : "List view" }).click();
      if (surface.select) {
        await page.getByRole("button", { name: "Select", exact: true }).click();
        const boxes = page.getByRole("checkbox", { name: /^Select / });
        await boxes.nth(0).check();
        await boxes.nth(1).check();
      }
      const found: string[] = [];
      for (const theme of ["dark", "light"]) {
        await page.evaluate((t) => document.querySelector(".ws.ws-signal")?.setAttribute("data-theme", t), theme);
        for (const tab of surface.tabs ?? [null]) {
          if (tab) {
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.getByRole("tab", { name: tab, exact: true }).click();
          }
          for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 900 });
            await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
            for (const p of await problemsAt(page)) found.push(`${theme} ${width}${tab ? ` ${tab}` : ""}: ${p}`);
          }
        }
      }
      expect(found, found.slice(0, 25).join("\n")).toEqual([]);
    });
  }
});

// Screenshots at the widths the audit named, for a person to compare. "Before" re-applies the rules this change replaced (the score
// card's fixed two-column row, the Platform matrix's single-line header) to the same fixture; "after" is the page as built.
const BEFORE_CSS = `[class*="figma-report-module"][class*="__ovTop"] { display: grid !important; grid-template-columns: auto minmax(0, 1fr) !important; } [class*="figma-report-module"][class*="__matrixHead"], [class*="figma-report-module"][class*="__matrixChips"] { flex-wrap: nowrap !important; }`;
test("before-and-after screenshots at 320, 912, 1024 and 1100", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "taken once");
  test.setTimeout(120_000);
  const dir = "docs/ui-qa/viewport";
  fs.mkdirSync(dir, { recursive: true });
  for (const [width, tab] of [[320, "Platform"], [912, "Overview"], [1024, "Overview"], [1100, "Overview"]] as const) {
    for (const theme of ["dark", "light"]) {
      for (const when of ["before", "after"]) {
        // Loaded at its final width, so the sidebar is already a closed drawer on a phone (resizing mid-page caught it sliding).
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/qa/report?method=3&placements=all&shell=1", { waitUntil: "networkidle" });
        await page.evaluate((t) => document.querySelector(".ws.ws-signal")?.setAttribute("data-theme", t), theme);
        await page.getByRole("tab", { name: tab, exact: true }).click();
        if (when === "before") await page.addStyleTag({ content: BEFORE_CSS });
        const target = tab === "Platform" ? page.locator('[class*="__matrix"]').first() : page.locator('[class*="__card"]').first();
        await target.evaluate((e) => window.scrollTo(0, Math.max(0, e.getBoundingClientRect().top + window.scrollY - 80)));
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${dir}/${width}-${tab.toLowerCase()}-${theme}-${when}.png` });
      }
    }
  }
});

test("the checks catch the audited faults when the replaced rules are put back", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "checked once");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/qa/report?method=3&placements=all&shell=1", { waitUntil: "networkidle" });
  await page.addStyleTag({ content: BEFORE_CSS });
  await page.setViewportSize({ width: 912, height: 900 });
  expect((await problemsAt(page)).join(" ")).toMatch(/text wider than its box.*improvements|Minor improvements/i);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("tab", { name: "Platform", exact: true }).click();
  await page.setViewportSize({ width: 320, height: 900 });
  expect((await problemsAt(page)).join(" ")).toMatch(/page scrolls sideways/);
});
