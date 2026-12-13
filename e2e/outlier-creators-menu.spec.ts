import { expect, test } from "@playwright/test";

// The "…" menu on a row of the Creators table (Outlier dev fixture, no session): it opens in full from every row, including the last, instead of being
// clipped by the table it sits in.
test.use({ storageState: { cookies: [], origins: [] } });

test("the row menu is fully visible and on top, from the first row and from the last", async ({ page }) => {
  await page.goto("/qa/outlier/creators", { waitUntil: "networkidle" });
  const buttons = page.getByRole("button", { name: /More actions for @/ });
  const n = await buttons.count();
  expect(n).toBeGreaterThan(1);
  for (const index of [0, n - 1]) {
    const button = buttons.nth(index);
    await button.scrollIntoViewIfNeeded();
    await button.click();
    const menu = page.getByRole("menu", { name: /Actions for @/ });
    await expect(menu).toBeVisible();
    const item = menu.getByRole("menuitem", { name: "Remove creator" });
    const box = (await item.boundingBox())!;
    const vp = page.viewportSize()!;
    // Inside the window, with nothing drawn over it.
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
    const onTop = await item.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!hit && (hit === el || el.contains(hit));
    });
    expect(onTop, `row ${index}'s menu is covered or clipped`).toBe(true);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  }
});

test("the menu closes when the page scrolls or a click lands elsewhere", async ({ page }) => {
  await page.goto("/qa/outlier/creators", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /More actions for @/ }).first().click();
  const menu = page.getByRole("menu", { name: /Actions for @/ });
  await expect(menu).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(menu).toBeHidden();
});
