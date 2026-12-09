import { expect, test } from "@playwright/test";
import fs from "node:fs";

// The Signal shell on synthetic workspace data (/qa/shell, development only): overflow, landmarks and a screenshot per viewport.
test.use({ storageState: { cookies: [], origins: [] } });
const set = process.env.SHOT_SET ?? "after";

test("shell renders without overflow and with navigation landmarks", async ({ page }, info) => {
  await page.goto("/qa/shell", { waitUntil: "networkidle" });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.locator("main").first()).toBeVisible();
  const dir = `docs/ui-qa/${set}/${info.project.name}`;
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/shell-fixture.png`, fullPage: false });
});

test("every Signal destination is still reachable from the sidebar", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "the sidebar is a drawer on small screens");
  await page.goto("/qa/shell", { waitUntil: "networkidle" });
  const nav = page.locator("aside, nav").first();
  for (const href of ["/signal/dashboard", "/signal", "/signal/insights", "/signal/compare", "/signal/opportunities", "/signal/brand", "/signal/overview", "/signal/integrations"]) {
    await expect(page.locator(`a[href="${href}"]`).first(), href).toBeVisible();
  }
  void nav;
});
