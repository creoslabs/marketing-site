import { expect, test } from "@playwright/test";
import fs from "node:fs";

// The shared primitives sheet needs no session. Checks the shared control sizes, that nothing overflows, and saves a screenshot.
test.use({ storageState: { cookies: [], origins: [] } });
const set = process.env.SHOT_SET ?? "after";

test("design-system sheet", async ({ page }, info) => {
  await page.goto("/qa/design-system", { waitUntil: "networkidle" });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // Buttons and inputs share one height: 36px, or 44px on touch devices.
  const coarse = info.project.name === "mobile";
  const expected = coarse ? 44 : 36;
  for (const sel of ['button:has-text("Primary")', 'input[aria-label="Text input"]', 'select[aria-label="Select"]']) {
    const h = await page.locator(sel).first().evaluate((el) => Math.round(el.getBoundingClientRect().height));
    expect(h, sel).toBe(expected);
  }

  // Keyboard focus is visible: tabbing to a button gives it a 2px outline.
  await page.keyboard.press("Tab");
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement as Element).outlineWidth);
  expect(outline).toBe("2px");

  const dir = `docs/ui-qa/${set}/${info.project.name}`;
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/design-system.png`, fullPage: true });
});
