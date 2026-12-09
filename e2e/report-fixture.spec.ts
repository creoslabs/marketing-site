import { expect, test } from "@playwright/test";
import fs from "node:fs";

// The report on synthetic data (/qa/report, development only): the four tabs from the Signal Design File. Checks that each tab renders
// without horizontal overflow at every viewport and saves screenshots. A fixture, not production data.
test.use({ storageState: { cookies: [], origins: [] } });
const set = process.env.SHOT_SET ?? "after";

const TABS = ["Overview", "Creative", "Technical", "Platform"];

test("report tabs", async ({ page }, info) => {
  const dir = `docs/ui-qa/${set}/${info.project.name}/fixture-report`;
  fs.mkdirSync(dir, { recursive: true });
  await page.goto("/qa/report", { waitUntil: "networkidle" });
  for (const name of TABS) {
    await page.getByRole("tab", { name: new RegExp(`^${name}`) }).click();
    await expect(page.getByRole("tab", { name: new RegExp(`^${name}`) })).toHaveAttribute("aria-selected", "true");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${name} overflows horizontally`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${dir}/${name.toLowerCase()}.png`, fullPage: true });
  }
});

test("all four tabs fit inside the viewport", async ({ page }) => {
  await page.goto("/qa/report", { waitUntil: "networkidle" });
  const vw = page.viewportSize()!.width;
  const rects = await page.locator('[role="tab"]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right }; }));
  expect(rects.length).toBe(4);
  for (const r of rects) {
    expect(r.l).toBeGreaterThanOrEqual(0);
    expect(r.r).toBeLessThanOrEqual(vw);
  }
});
