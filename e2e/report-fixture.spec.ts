import { expect, test } from "@playwright/test";
import fs from "node:fs";

// The report on synthetic data (/qa/report, development only). Checks navigation, layout stability and overflow at each viewport and saves screenshots.
// This is a fixture, not production data: it shows how the real assessment code lays out, nothing about any real creative.
test.use({ storageState: { cookies: [], origins: [] } });
const set = process.env.SHOT_SET ?? "after";

const VIEWS: [string, string][] = [
  ["overview", ""],
  ["recommendations", "?tab=recommendations"],
  ["strategy", "?tab=analysis&mode=strategy"],
  ["checks", "?tab=analysis&mode=checks"],
  ["evidence", "?tab=analysis&mode=evidence"],
];

test("report views", async ({ page }, info) => {
  const dir = `docs/ui-qa/${set}/${info.project.name}/fixture-report`;
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, q] of VIEWS) {
    await page.goto(`/qa/report${q}`, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${name} overflows horizontally`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
  }
  // Tab widths do not change with the selection.
  await page.goto("/qa/report", { waitUntil: "networkidle" });
  const widths = async () => page.locator('[role="tab"]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
  const before = await widths();
  await page.locator('[role="tab"]').nth(1).click();
  expect(await widths()).toEqual(before);
});

test("overview recommendations expand inline and link to the full recommendation", async ({ page }) => {
  await page.goto("/qa/report", { waitUntil: "networkidle" });
  const row = page.locator('button[aria-expanded]').filter({ hasText: /^0?1/ }).first();
  await expect(row).toHaveAttribute("aria-expanded", "false");
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("What to change", { exact: true }).first()).toBeVisible();
  // Expanding stays on the Overview.
  await expect(page.locator('[role="tab"][aria-selected="true"]')).toContainText("Overview");
  await page.getByRole("button", { name: "Open the full recommendation" }).click();
  await expect(page.locator('[role="tab"][aria-selected="true"]')).toContainText("Recommendations");
});

test("evidence defaults the safe zone to off", async ({ page }) => {
  await page.goto("/qa/report?tab=analysis&mode=evidence", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: /Safe zone: off/ })).toBeVisible();
});

test("all three tabs fit inside the viewport", async ({ page }) => {
  await page.goto("/qa/report?tab=analysis&mode=strategy", { waitUntil: "networkidle" });
  const vw = page.viewportSize()!.width;
  const rects = await page.locator('[role="tab"]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right }; }));
  for (const r of rects) {
    expect(r.l).toBeGreaterThanOrEqual(0);
    expect(r.r).toBeLessThanOrEqual(vw);
  }
});
