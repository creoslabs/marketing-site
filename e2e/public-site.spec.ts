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

test("the two product cards on the homepage share their rows, so their pictures, tags and links line up", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("#products article");
  await expect(cards).toHaveCount(2);
  const boxes = await cards.evaluateAll((els) => els.map((el) => ({ top: el.getBoundingClientRect().top, rows: [...el.children].map((c) => Math.round(c.getBoundingClientRect().height)), h: Math.round(el.getBoundingClientRect().height) })));
  // Side by side (wide enough): same height, and every row the same height in both. Stacked (narrow): nothing to compare.
  if (Math.abs(boxes[0].top - boxes[1].top) < 2) {
    expect(boxes[0].h).toBe(boxes[1].h);
    expect(boxes[0].rows).toEqual(boxes[1].rows);
  }
});

test("the Signal page names no Snapchat or Pinterest, and shows no asset as ready for review", async ({ page }) => {
  for (const path of ["/", "/products/signal"]) {
    await page.goto(path);
    const text = (await page.locator("body").innerText()).toLowerCase();
    expect(text, path).not.toMatch(/snapchat|pinterest/);
    expect(text, path).not.toContain("ready for review");
    const alts = (await page.locator("img").evaluateAll((els) => els.map((e) => e.getAttribute("alt") ?? ""))).join(" ").toLowerCase();
    expect(alts, path).not.toMatch(/snapchat|pinterest|ready for review/);
  }
  await page.goto("/products/signal");
  await expect(page.getByLabel("Supported platforms and their placements").getByRole("listitem")).toHaveCount(3);
});

test("See it in action offers the example report, not a second request-access button", async ({ page }) => {
  await page.goto("/products/signal");
  const demo = page.locator("#demo");
  await expect(demo.getByRole("link", { name: /example report/i })).toBeVisible();
  await expect(demo.getByRole("link", { name: /request access/i })).toHaveCount(0);
});

test("the Signal FAQs answer what a buyer asks, and say only what the plans and the privacy policy say", async ({ page }) => {
  await page.goto("/products/signal");
  const faq = page.locator("#faq");
  const questions = (await faq.locator("summary").allInnerTexts()).map((q) => q.trim());
  expect(questions).toEqual([
    "What can Signal check, and on which platforms?",
    "What does the score mean?",
    "What do I get in a report?",
    "Can I send a report to a client?",
    "Can I check a whole round of creative at once?",
    "Does Signal connect to my advertising accounts?",
    "What happens to the files I upload?",
    "How do I get access, and what does it cost?",
    "Already using Signal?",
  ]);
  // Answers are inside closed <details>, so read the page text, not what is visible.
  const text = (await faq.textContent()) ?? "";
  expect(text).toContain("Meta (Feed, Reels, Stories), TikTok (In-feed), YouTube (Shorts, Demand Gen, In-stream)");
  expect(text).toContain("A$49 a month for Brand, A$149 for Agency and A$299 for Agency Pro");
  expect(text).not.toMatch(/snapchat|pinterest/i);
  // The answer about files points at the policy that backs it.
  await expect(faq.locator('a[href="/privacy#collect"]')).toHaveText("privacy policy");
  await expect(faq.locator('a[href="#access"]')).toHaveText("Request early access");
});

test("an address that does not exist gets the site's own 404 page, with the 404 status and the ways back", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page).toHaveTitle(/Page not found/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/page not found/i);
  // The site's header and footer are there, so the visitor is never stranded.
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to home" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "Explore Signal" })).toHaveAttribute("href", "/products/signal");
  await expect(page.getByRole("link", { name: "Explore Outlier" })).toHaveAttribute("href", "/products/outlier");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  // A real page is not shown the 404.
  expect((await page.goto("/products/signal"))?.status()).toBe(200);
});

test("the Signal steps are Score, Review, Revise", async ({ page }) => {
  await page.goto("/products/signal");
  const steps = page.locator("#how h3");
  await expect(steps).toHaveText(["Score", "Review", "Revise"]);
  await expect(page.locator("#how")).not.toContainText(/benchmark/i);
});

test("the early-access sections no longer list the products beside the form", async ({ page }) => {
  for (const path of ["/products/signal", "/products/outlier"]) {
    await page.goto(path);
    const access = page.locator("#access");
    await expect(access.getByLabel("Email address")).toBeVisible();
    const text = (await access.innerText()).toLowerCase();
    expect(text, path).not.toContain("next in line");
    expect(text, path).not.toContain("something new is forming");
    expect(text, path).not.toContain("content intelligence");
    expect(text, path).not.toContain("creative analysis");
  }
});

test("the Outlier FAQs answer what a buyer asks, and say only what Outlier does", async ({ page }) => {
  await page.goto("/products/outlier");
  const faq = page.locator("#faq");
  const questions = (await faq.locator("summary").allInnerTexts()).map((q) => q.trim());
  expect(questions).toEqual([
    "Which platforms does Outlier support?",
    "Do I need to connect my own accounts?",
    "How is a post scored?",
    "What counts as an outlier?",
    "How often does it update?",
    "What does the analysis show?",
    "Does it write scripts for me?",
    "How do I get access, and what does it cost?",
    "Already using Outlier?",
  ]);
  const text = (await faq.textContent()) ?? "";
  // Outlier does write a starting script (Repurpose); the old answer said it did not.
  expect(text).toContain("drafts an original script");
  // YouTube is tracked and scored, but not analysed: the answers say so.
  expect(text).toContain("YouTube Shorts");
  expect(text).toContain("not for YouTube Shorts");
  expect(text).toContain("can’t be analysed this way");
  expect(text).not.toMatch(/\bNo\. It shows you the structure/);
  await expect(faq.locator('a[href="#access"]')).toHaveText("Request early access");
});
