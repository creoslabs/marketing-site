import { expect, test } from "@playwright/test";

// Admin > Outlier (dev fixture, no session): the pause switch is there, named, and says what it holds back.
test.use({ storageState: { cookies: [], origins: [] } });

test("Admin has an Outlier section with a named pause switch and a message field", async ({ page }) => {
  await page.goto("/qa/admin?tab=outlier", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Pause fetching posts" })).toBeVisible();
  const sw = page.getByRole("switch", { name: "Pause Outlier pulls" });
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText("Pulls are running")).toBeVisible();
  await expect(page.getByLabel("Message shown to people who try to pull")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("turning the switch on asks the server, and a failure is reported without flipping it", async ({ page }) => {
  await page.route("**/api/admin/outlier-pause", (route) => route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: "This needs migration 0043 (platform_settings) applied in Supabase first." }) }));
  await page.goto("/qa/admin?tab=outlier", { waitUntil: "networkidle" });
  const sw = page.getByRole("switch", { name: "Pause Outlier pulls" });
  await sw.click();
  await expect(page.getByText(/migration 0043/)).toBeVisible();
  await expect(sw).toHaveAttribute("aria-checked", "false");
});

test("when the server says pulls are paused, the switch shows it and the message can be saved", async ({ page }) => {
  let saved: unknown = null;
  await page.route("**/api/admin/outlier-pause", async (route) => {
    saved = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ paused: true, note: "Back Monday.", since: new Date().toISOString(), source: "setting" }) });
  });
  await page.goto("/qa/admin?tab=outlier", { waitUntil: "networkidle" });
  await page.getByLabel("Message shown to people who try to pull").fill("Back Monday.");
  await page.getByRole("switch", { name: "Pause Outlier pulls" }).click();
  await expect(page.getByRole("switch", { name: "Pause Outlier pulls" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Pulls are paused", { exact: true })).toBeVisible();
  expect(saved).toEqual({ paused: true, note: "Back Monday." });
});
