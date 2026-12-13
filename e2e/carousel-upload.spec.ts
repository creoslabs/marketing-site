import { expect, test } from "@playwright/test";

// The carousel switch on the New analysis screen (/qa/analyze, development only). Choosing files here does not upload or analyse
// anything. `?carousels=on` stands in for the server flag that keeps carousels off in the product until the analysis is built.
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const slides = ["slide-1.png", "slide-2.png", "slide-3.png"].map((name) => ({ name, mimeType: "image/png", buffer: png }));
const switchName = "Analyse as one carousel";

test("several images can be analysed one by one (the default) or as one carousel", async ({ page }) => {
  await page.goto("/qa/analyze?carousels=on", { waitUntil: "networkidle" });
  await page.setInputFiles('input[type="file"]', slides);
  const toggle = page.getByRole("switch", { name: switchName });
  await expect(toggle).toBeVisible();
  // Off until chosen: each image stays its own analysis.
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText(/Slide \d of 3/)).toHaveCount(0);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("3 slides")).toBeVisible();
  await expect(page.getByText(/Slide \d of 3/)).toHaveCount(3);
  await expect(page.getByText(/count as one analysis/)).toBeVisible();

  // The order is set with buttons, so it works from the keyboard and on a phone.
  const names = page.getByText(/^slide-\d\.png$/);
  await expect(names.first()).toHaveText("slide-1.png");
  await expect(page.getByRole("button", { name: "Move slide 1 up" })).toBeDisabled();
  await page.getByRole("button", { name: "Move slide 1 down" }).click();
  await expect(names.first()).toHaveText("slide-2.png");
  await expect(page.getByRole("button", { name: "Move slide 3 down" })).toBeDisabled();

  // Back off: the slide numbers go and the files are separate again.
  await toggle.click();
  await expect(page.getByText(/Slide \d of 3/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("one image is never offered as a carousel", async ({ page }) => {
  await page.goto("/qa/analyze?carousels=on", { waitUntil: "networkidle" });
  await page.setInputFiles('input[type="file"]', slides.slice(0, 1));
  await expect(page.getByText("slide-1.png")).toBeVisible();
  await expect(page.getByRole("switch", { name: switchName })).toHaveCount(0);
});

test("with carousels off there is no switch at all", async ({ page }) => {
  await page.goto("/qa/analyze", { waitUntil: "networkidle" });
  await page.setInputFiles('input[type="file"]', slides);
  await expect(page.getByText("slide-3.png")).toBeVisible();
  await expect(page.getByRole("switch", { name: switchName })).toHaveCount(0);
});
