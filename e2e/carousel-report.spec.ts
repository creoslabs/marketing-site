import { expect, test } from "@playwright/test";

// The carousel report on synthetic data (/qa/report?format=carousel, development only): the slide viewer, the slide-aware findings, the
// safe-zone and checks cards, and the library card. A fixture, not production data.
test.use({ storageState: { cookies: [], origins: [] } });

test("the viewer shows one slide at a time and everything beside it follows", async ({ page }) => {
  await page.goto("/qa/report?format=carousel", { waitUntil: "networkidle" });
  const viewer = page.getByRole("region", { name: "Carousel slides" });
  await expect(viewer.getByText("Slide 01 of 03")).toBeVisible();
  await expect(page.getByText("Carousel", { exact: true })).toBeVisible();
  await expect(page.getByText("3 slides", { exact: true })).toBeVisible();
  await expect(page.getByText("1080 × 1080 per slide")).toBeVisible();

  // Choose slide 2 from its thumbnail: the label, the safe-zone card and the checks card move to it.
  await viewer.getByRole("button", { name: "Show slide 2" }).click();
  await expect(viewer.getByText("Slide 02 of 03")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Slide 02 safe zone" })).toBeVisible();
  await expect(page.getByLabel("Slide 2 checks")).toContainText("Text legibility");
  // The findings that are about slide 2 are outlined; the ones about the whole sequence are not.
  const selected = page.locator('details[data-selected="true"]');
  await expect(selected.first()).toContainText("Slide 02");
  expect(await selected.count()).toBeGreaterThan(0);

  // Arrow keys move through the slides; the ends are disabled, never wrapped.
  await viewer.getByRole("button", { name: "Next slide" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(viewer.getByText("Slide 03 of 03")).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Next slide" })).toBeDisabled();
});

test("every tab still opens and nothing overflows", async ({ page }) => {
  await page.goto("/qa/report?format=carousel", { waitUntil: "networkidle" });
  for (const name of ["Overview", "Creative", "Technical", "Platform"]) {
    await page.getByRole("tab", { name: new RegExp(`^${name}`) }).click();
    await expect(page.getByRole("tab", { name: new RegExp(`^${name}`) })).toHaveAttribute("aria-selected", "true");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${name} overflows horizontally`).toBeLessThanOrEqual(0);
  }
});

test("the library says a carousel is a carousel, with how many slides", async ({ page }) => {
  await page.goto("/qa/library?carousel=1", { waitUntil: "networkidle" });
  await expect(page.getByText("Carousel · 4 slides").first()).toBeVisible();
  await expect(page.getByText("Fixture carousel 4 slides").first()).toBeVisible();
  // Its placement filter is the one every Meta Feed creative uses: a carousel is not a separate filter row.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
