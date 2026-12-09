import { expect, test } from "@playwright/test";

// These run without a session: they check that protected areas stay protected and the sign-in page renders.
test.use({ storageState: { cookies: [], origins: [] } });

test("the sign-in page renders", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("form")).toBeVisible();
});

for (const path of ["/signal", "/signal/dashboard", "/signal/compare", "/workspace/billing"]) {
  test(`${path} requires sign-in`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  });
}

test("no page overflows horizontally on the sign-in page", async ({ page }) => {
  await page.goto("/login");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
