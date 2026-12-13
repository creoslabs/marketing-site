import { expect, test } from "@playwright/test";

// The public pages, without a session: the address and sharing tags each page gives, the early-access buttons and form, and the public example report.
test.use({ storageState: { cookies: [], origins: [] } });

const SITE = "https://www.creos-labs.com";
const PAGES = [
  { path: "/", canonical: SITE, title: /Marketing, engineered/ },
  { path: "/products/signal", canonical: `${SITE}/products/signal`, title: /^Signal/ },
  { path: "/products/outlier", canonical: `${SITE}/products/outlier`, title: /^Outlier/ },
  { path: "/examples/signal", canonical: `${SITE}/examples/signal`, title: /Example Signal report/ },
  { path: "/about", canonical: `${SITE}/about`, title: /^About/ },
  { path: "/privacy", canonical: `${SITE}/privacy`, title: /^Privacy/ },
  { path: "/terms", canonical: `${SITE}/terms`, title: /^Terms/ },
  { path: "/cookies", canonical: `${SITE}/cookies`, title: /^Cookie/ },
];

for (const p of PAGES) {
  test(`${p.path} says what it is when it is shared and indexed`, async ({ page }) => {
    await page.goto(p.path);
    const meta = (sel: string, attr = "content") => page.locator(sel).first().getAttribute(attr);
    await expect(page).toHaveTitle(p.title);
    expect(await meta('link[rel="canonical"]', "href")).toBe(p.canonical);
    expect(await meta('meta[property="og:url"]')).toBe(p.canonical);
    expect(await meta('meta[property="og:title"]')).toBe(await page.title());
    expect(await meta('meta[name="twitter:title"]')).toBe(await page.title());
    expect(await meta('meta[property="og:description"]')).toBeTruthy();
    expect(await meta('meta[property="og:image"]')).toMatch(/^https:\/\/www\.creos-labs\.com\/opengraph-image\.png/);
    expect(await meta('meta[name="twitter:image"]')).toMatch(/^https:\/\/www\.creos-labs\.com\/twitter-image\.png/);
    expect(await meta('meta[name="twitter:card"]')).toBe("summary_large_image");
    // A page is not marked as not-for-search by accident.
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  });
}

test("no two public pages share an address", async ({ page }) => {
  const seen = new Set<string>();
  for (const p of PAGES) {
    await page.goto(p.path);
    const href = (await page.locator('link[rel="canonical"]').first().getAttribute("href")) ?? "";
    expect(seen.has(href), `${p.path} repeats ${href}`).toBe(false);
    seen.add(href);
  }
});

test("the sitemap lists every public page, and each opens", async ({ page, request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  for (const p of PAGES) expect(xml, p.path).toContain(`<loc>${p.canonical}</loc>`);
  for (const p of PAGES) expect((await request.get(p.path)).status(), p.path).toBe(200);
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  expect(robots).toMatch(/Disallow: \/api\//);
  void page;
});

for (const product of ["signal", "outlier"]) {
  test(`the ${product} page opens with a clear early-access button that goes to the form`, async ({ page }) => {
    await page.goto(`/products/${product}`);
    const cta = page.locator("main a", { hasText: "Request early access" }).first();
    await expect(cta).toBeVisible();
    // It is in the first screen, not further down the page.
    const box = await cta.boundingBox();
    expect(box!.y).toBeLessThan(page.viewportSize()!.height);
    await cta.click();
    await expect(page).toHaveURL(/#access$/);
    await expect(page.getByLabel("Email address")).toBeInViewport();
  });
}

test("asking for early access sends the email once, confirms it, and counts one lead without the email", async ({ page }) => {
  const sent: string[] = [];
  await page.route("**/api/waitlist", async (route) => {
    sent.push(route.request().postData() ?? "");
    await route.fulfill({ json: { ok: true } });
  });
  // Google Analytics' script is not fetched; its own setup still queues events on window.dataLayer.
  await page.route("**/googletagmanager.com/**", (route) => route.abort());
  await page.goto("/products/signal");
  await page.getByLabel("Email address").fill("e2e-check@example.com");
  await page.getByRole("button", { name: /request access/i }).click();
  await expect(page.getByRole("status")).toContainText(/on the list/i);
  expect(sent).toHaveLength(1);
  expect(JSON.parse(sent[0])).toEqual({ email: "e2e-check@example.com" });
  const events = await page.evaluate(() => ((window as unknown as { dataLayer?: IArguments[] }).dataLayer ?? []).map((a) => Array.from(a)));
  const leads = events.filter((e) => e[0] === "event" && e[1] === "generate_lead");
  expect(leads, "one generate_lead event in Google Analytics' queue").toHaveLength(1);
  expect(JSON.stringify(leads)).not.toContain("e2e-check@example.com");
  expect(leads[0][2]).toMatchObject({ method: "early_access_form", source: "/products/signal" });
});

test("a refused request tells the visitor and keeps the form", async ({ page }) => {
  await page.route("**/api/waitlist", (route) => route.fulfill({ status: 500, json: { error: "Couldn't save that just now. Please email hello@creos-labs.com." } }));
  await page.goto("/products/signal");
  await page.getByLabel("Email address").fill("e2e-check@example.com");
  await page.getByRole("button", { name: /request access/i }).click();
  await expect(page.locator("p[role=alert]")).toContainText("hello@creos-labs.com");
  await expect(page.getByLabel("Email address")).toBeVisible();
});

test("the example report opens without signing in, says it is an example, and offers the way in", async ({ page }) => {
  await page.goto("/examples/signal");
  await expect(page).not.toHaveURL(/login/);
  await expect(page.getByText("Illustrative data", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/example/i);
  await expect(page.getByText("OVERALL READINESS").first()).toBeVisible();
  const cta = page.getByRole("link", { name: "Request early access" }).first();
  await expect(cta).toHaveAttribute("href", "/products/signal#access");
  // Read-only: none of the app's actions are offered.
  await expect(page.getByRole("button", { name: /upload revision|mark analysis complete|share report|export pdf/i })).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("the Signal page's pictures are the product, named as examples, and load", async ({ page }) => {
  await page.goto("/products/signal");
  const shots = page.locator("figure img");
  expect(await shots.count()).toBeGreaterThanOrEqual(3);
  for (let i = 0; i < (await shots.count()); i++) {
    await shots.nth(i).scrollIntoViewIfNeeded();
    await expect.poll(() => shots.nth(i).evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0)).toBe(true);
    expect(await shots.nth(i).getAttribute("alt")).toBeTruthy();
  }
  await expect(page.getByText(/illustrative example data|on illustrative data/i).first()).toBeVisible();
});
