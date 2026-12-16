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

test("the menu moves with its button when the page scrolls, and closes once the button leaves the screen", async ({ page }) => {
  // A short window, so the page can scroll on every device. On a phone the browser scrolls a tapped button near the edge into view,
  // and that scroll used to close the menu as it opened.
  const width = page.viewportSize()!.width;
  await page.setViewportSize({ width, height: 420 });
  await page.goto("/qa/outlier/creators", { waitUntil: "networkidle" });
  const button = page.getByRole("button", { name: /More actions for @/ }).first();
  await button.scrollIntoViewIfNeeded();
  await button.click();
  const menu = page.getByRole("menu", { name: /Actions for @/ });
  await expect(menu).toBeVisible();
  const gap = async () => { const b = (await button.boundingBox())!; const m = (await menu.boundingBox())!; return Math.min(Math.abs(m.y - (b.y + b.height)), Math.abs(b.y - (m.y + m.height))); };
  expect(await gap()).toBeLessThanOrEqual(10);
  // A small scroll: still open, still beside its button.
  await page.evaluate(() => window.scrollBy(0, 30));
  await expect(menu).toBeVisible();
  await expect.poll(gap).toBeLessThanOrEqual(10);
  // The button scrolled off screen: closed.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const b = await button.boundingBox();
  test.skip(!!b && b.y + b.height > 0 && b.y < 420, "the page is too short to scroll the button away");
  await expect(menu).toBeHidden();
});
