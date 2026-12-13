import { expect, test } from "@playwright/test";

// Pulling on Outlier (dev fixture, no session; the API is stubbed): it starts at once, with no "Pull N handles?" confirmation first,
// however many handles there are, and says what happened afterwards.
test.use({ storageState: { cookies: [], origins: [] } });

test("Pull now on the Progress page starts straight away, with no confirmation dialog", async ({ page }) => {
  const pulls: unknown[] = [];
  await page.route("**/api/outlier/pull", async (route) => {
    pulls.push(JSON.parse(route.request().postData() ?? "{}"));
    await route.fulfill({ json: { newCount: 2, totalPulled: 30, autoAnalyzed: null } });
  });
  let usageAsked = false;
  await page.route("**/api/outlier/usage", async (route) => {
    usageAsked = true;
    await route.fulfill({ json: { usage: null } });
  });
  await page.goto("/qa/outlier/progress", { waitUntil: "networkidle" });
  const button = page.getByRole("button", { name: "Pull now" }).first();
  await expect(button).toBeVisible();
  await button.click();
  // The fixture watchlist has several handles, which is the case that used to ask first.
  await expect.poll(() => pulls.length).toBeGreaterThan(1);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(/Pull \d+ handles\?/)).toHaveCount(0);
  // It does not even look up the month's spend first.
  expect(usageAsked).toBe(false);
});
