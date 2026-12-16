import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";

// The placement selector on New analysis (/qa/analyze) and the placement preview on the report (/qa/report), development fixtures
// only. Choosing files here reads them in the browser; nothing is uploaded or analysed. Real files are made with ffmpeg so the
// browser reads real dimensions and lengths.
let dir: string;
const media: Record<string, Buffer> = {};
test.beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "placements-e2e-"));
  const make = (name: string, args: string[]) => {
    const out = path.join(dir, name);
    execFileSync("ffmpeg", ["-v", "error", ...args, "-y", out]);
    media[name] = readFileSync(out);
  };
  make("testimonial-16x9.mp4", ["-f", "lavfi", "-i", "testsrc=size=1280x720:rate=10:duration=20", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "ultrafast"]);
  make("story-9x16.mp4", ["-f", "lavfi", "-i", "testsrc=size=720x1280:rate=10:duration=12", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "ultrafast"]);
  make("square.png", ["-f", "lavfi", "-i", "testsrc=size=1080x1080", "-frames:v", "1"]);
});
test.afterAll(() => rmSync(dir, { recursive: true, force: true }));

const file = (name: string, mimeType: string) => ({ name, mimeType, buffer: media[name] });
// One platform's placements at a time (since 2026-12-14): a "Platforms" tab list, and the open platform's placements as checkboxes
// named with their platform ("YouTube In-Stream").
const placements = (page: import("@playwright/test").Page) => page.getByRole("tabpanel");
const box = (page: import("@playwright/test").Page, name: string) => placements(page).getByRole("checkbox", { name, exact: true });
const platform = (page: import("@playwright/test").Page, name: RegExp) => page.getByRole("tablist", { name: "Platforms" }).getByRole("tab", { name });
const run = (page: import("@playwright/test").Page) => page.getByRole("button", { name: /Run analysis/ });

test("a 16:9 video on YouTube suggests In-Stream and In-Feed, flags Shorts, and only what is ticked is assessed", async ({ page }) => {
  await page.goto("/qa/analyze?platforms=youtube", { waitUntil: "networkidle" });
  await page.setInputFiles('input[type="file"]', [file("testimonial-16x9.mp4", "video/mp4")]);
  await platform(page, /^YouTube/).click();
  await expect(box(page, "YouTube In-Stream")).toBeChecked();
  await expect(box(page, "YouTube In-Feed")).toBeChecked();
  await expect(box(page, "YouTube Shorts")).not.toBeChecked();
  await expect(placements(page).getByText("May need adapting")).toBeVisible();
  // Demand Gen is a campaign type and Spark Ads an ad format: neither is offered as a placement.
  await expect(page.getByText(/Demand Gen|Spark Ads/)).toHaveCount(0);

  // Choosing Shorts anyway is allowed, and the reason is shown.
  await box(page, "YouTube Shorts").check();
  await expect(placements(page).getByText(/isn't the recommended shape for Shorts/)).toBeVisible();

  // At least one confirmed placement before anything starts.
  for (const name of ["YouTube In-Stream", "YouTube In-Feed", "YouTube Shorts"]) await box(page, name).uncheck();
  await expect(page.getByRole("alert").filter({ hasText: "Choose at least one placement." })).toBeVisible();
  await expect(run(page)).toBeDisabled();
  await box(page, "YouTube In-Stream").check();
  await expect(run(page)).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("Meta offers three placements, Feed, Stories and Reels, and a 9:16 video is suggested for Stories and Reels", async ({ page }) => {
  await page.goto("/qa/analyze?platforms=meta", { waitUntil: "networkidle" });
  await page.setInputFiles('input[type="file"]', [file("story-9x16.mp4", "video/mp4")]);
  await platform(page, /^Meta/).click();
  await expect(placements(page).getByRole("checkbox")).toHaveCount(3);
  // No per-app rows: each placement covers Facebook and Instagram.
  await expect(placements(page).getByText(/Facebook|Instagram/)).toHaveCount(0);
  for (const name of ["Meta Stories", "Meta Reels"]) await expect(box(page, name)).toBeChecked();
  // Facebook Feed does not accept 9:16, and Meta's Feed takes the stricter app: not pre-selected, still selectable.
  await expect(box(page, "Meta Feed")).not.toBeChecked();
  await expect(box(page, "Meta Feed")).toBeEnabled();
});

test("a still image cannot be sent to video-only placements", async ({ page }) => {
  await page.goto("/qa/analyze?platforms=meta,tiktok", { waitUntil: "networkidle" });
  await page.setInputFiles('input[type="file"]', [file("square.png", "image/png")]);
  // TikTok runs video only: no placement to tick, said once.
  await platform(page, /^TikTok/).click();
  await expect(placements(page).getByRole("checkbox")).toHaveCount(0);
  await expect(placements(page)).toHaveText("TikTok runs video only.");
  // On Meta the same image is suggested for Feed, and the analysis can start.
  await platform(page, /^Meta/).click();
  await expect(box(page, "Meta Feed")).toBeChecked();
  await expect(run(page)).toBeEnabled();
});

test("the report previews each assessed placement, the creative whole at its own shape, and names how the score was made", async ({ page }) => {
  await page.goto("/qa/report?placements=shorts", { waitUntil: "networkidle" });
  await expect(page.getByText(/^Average of 3 placements: YouTube In-Stream \d+, YouTube In-Feed \d+, YouTube Shorts \d+\.$/)).toBeVisible();
  await page.getByRole("tab", { name: "Technical" }).click();
  const pick = page.getByRole("combobox", { name: "Placement to preview" });
  await expect(pick.locator("option")).toHaveText(["YouTube In-Stream", "YouTube In-Feed", "YouTube Shorts"]);
  await expect(page.getByText("16:9 · Fills the frame")).toBeVisible();
  await pick.selectOption("YouTube Shorts");
  await expect(page.getByText("9:16 · Bars above and below")).toBeVisible();
  await expect(page.getByText(/Google serves horizontal video in Shorts with blurred bars/)).toBeVisible();
  // Never cropped: the picture keeps its own shape inside the frame.
  const fit = await page.locator('[role="img"][aria-label^="YouTube Shorts preview"] img').evaluate((el) => getComputedStyle(el).objectFit);
  expect(fit).toBe("contain");
  // Placements not chosen are never named.
  await expect(page.getByText(/Demand Gen/)).toHaveCount(0);
});

test("with two placements the report needs no Shorts and never mentions it", async ({ page }) => {
  await page.goto("/qa/report", { waitUntil: "networkidle" });
  await expect(page.getByText(/Shorts/)).toHaveCount(0);
  await page.getByRole("tab", { name: "Platform" }).click();
  await expect(page.getByText(/Shorts/)).toHaveCount(0);
});
