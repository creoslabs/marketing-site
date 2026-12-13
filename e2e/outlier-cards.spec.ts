import { expect, test } from "@playwright/test";

// The Outlier post cards and the post page (dev fixtures, no session): every thumbnail is 9:16 with rounded corners, the creator is at the top
// left of a card and the platform's own mark at the top right, the score and the views are set large, and a post says where its transcript stands.
test.use({ storageState: { cookies: [], origins: [] } });

const ratio = async (loc: import("@playwright/test").Locator) => {
  const b = await loc.boundingBox();
  return b ? b.width / b.height : 0;
};

test("Feed cards: handle top left, platform mark top right, a 9:16 rounded thumbnail, a large score and views", async ({ page }) => {
  await page.goto("/qa/outlier/feed", { waitUntil: "networkidle" });
  const card = page.locator("a[aria-label*='Open post']").first();
  await expect(card).toBeVisible();
  const head = card.locator("span").first();
  const handle = head.locator("span").first();
  const logo = head.getByRole("img");
  await expect(handle).toContainText("@");
  await expect(logo).toHaveAttribute("aria-label", /TikTok|Instagram|YouTube/);
  const hb = (await handle.boundingBox())!;
  const lb = (await logo.boundingBox())!;
  expect(hb.x).toBeLessThan(lb.x); // handle at the left, mark at the right
  // The platform is a mark, not a word.
  await expect(head).not.toContainText(/^(TikTok|Instagram|YouTube)$/);

  const stage = card.locator("div[class*=stage]").first();
  expect(Math.abs((await ratio(stage)) - 9 / 16)).toBeLessThan(0.02);
  const radius = await stage.evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius));
  expect(radius).toBeGreaterThanOrEqual(10);

  const sizes = await card.evaluate((el) => {
    const px = (sel: string) => parseFloat(getComputedStyle(el.querySelector(sel) as Element).fontSize);
    return { score: px("[aria-label^='Outlier score']"), views: px("b"), title: px("span[class*=name]") };
  });
  expect(sizes.score).toBeGreaterThanOrEqual(20);
  expect(sizes.views).toBeGreaterThanOrEqual(16);
  expect(sizes.score).toBeGreaterThan(sizes.title);
});

test("a card says where the transcript stands", async ({ page }) => {
  await page.goto("/qa/outlier/feed", { waitUntil: "networkidle" });
  const chips = await page.locator("a[aria-label*='Open post'] span[class*=chip]").allInnerTexts();
  expect(chips.length).toBeGreaterThan(0);
  const states = ["Transcribed", "Transcribing…", "Transcript due", "Transcript failed"];
  expect(chips.some((c) => states.some((s) => c.includes(s)))).toBe(true);
});

test("Home: the top outlier and every card thumbnail are 9:16 and rounded", async ({ page }) => {
  await page.goto("/qa/outlier/home", { waitUntil: "networkidle" });
  const stages = page.locator("div[class*=stage]");
  const n = await stages.count();
  expect(n).toBeGreaterThan(1);
  for (let i = 0; i < n; i++) {
    const s = stages.nth(i);
    await s.scrollIntoViewIfNeeded();
    expect(Math.abs((await ratio(s)) - 9 / 16), `thumbnail ${i}`).toBeLessThan(0.03);
    expect(await s.evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThanOrEqual(10);
  }
});

test("Post page: a 9:16 rounded thumbnail, and a stats card with the score, three large figures and the rest in one row", async ({ page }) => {
  await page.goto("/qa/outlier/post", { waitUntil: "networkidle" });
  const stage = page.getByRole("img", { name: /Thumbnail of the post/ });
  expect(Math.abs((await ratio(stage)) - 9 / 16)).toBeLessThan(0.02);
  expect(await stage.evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThanOrEqual(10);

  const card = page.getByLabel("Outlier score").first();
  await expect(card).toContainText("Outlier score");
  const key = card.getByLabel("Key figures");
  await expect(key.locator("dt")).toHaveText(["Views", "Median", "Engagement"]);
  const more = card.getByLabel("More figures");
  expect(await more.locator("dt").count()).toBeGreaterThanOrEqual(3);
  // The three key figures are larger than the rest.
  const [k, m] = await Promise.all([key.locator("dd").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize)), more.locator("dd").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))]);
  expect(k).toBeGreaterThan(m);
  // The rest sit level in one row (the same top).
  const tops = await more.locator("div").evaluateAll((els) => els.slice(0, 3).map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
});

test("nothing overflows horizontally on the Feed, Home and Post", async ({ page }) => {
  for (const path of ["/qa/outlier/feed", "/qa/outlier/home", "/qa/outlier/post"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("Open on the platform opens the post in a new tab, safely", async ({ page }) => {
  await page.goto("/qa/outlier/post", { waitUntil: "networkidle" });
  const link = page.getByRole("link", { name: /Open on\s*(TikTok|Instagram|YouTube)/ });
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await expect(link).toHaveAttribute("href", /^https?:\/\//);
});
