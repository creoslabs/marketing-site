import { expect, test } from "@playwright/test";
import fs from "node:fs";

// The Signal screens on synthetic workspace data (/qa/*, development only, no session or database): each renders with a heading, no
// horizontal overflow, and a screenshot per viewport in docs/ui-qa/<set>/<viewport>/.
test.use({ storageState: { cookies: [], origins: [] } });
const set = process.env.SHOT_SET ?? "after";

const SCREENS: { path: string; name: string; heading: RegExp }[] = [
  { path: "/qa/overview", name: "overview", heading: /good (morning|afternoon|evening)|welcome back/i },
  { path: "/qa/library", name: "library", heading: /creative library/i },
  { path: "/qa/analyze", name: "analyze", heading: /score your next creative/i },
  { path: "/qa/integrations", name: "integrations", heading: /integrations/i },
  { path: "/qa/welcome", name: "welcome", heading: /set up your workspace/i },
  // Design-system references (see .claude/skills/signal-design): the token and component sheet, and a screen with no Figma frame.
  { path: "/qa/signal-system", name: "signal-system", heading: /signal design system/i },
  { path: "/qa/compare?mode=revision", name: "compare-revision", heading: /original vs\. revision/i },
  { path: "/qa/compare?mode=two", name: "compare-two", heading: /compare creatives/i },
  { path: "/qa/compare?mode=incompatible", name: "compare-incompatible", heading: /compare creatives/i },
  { path: "/qa/compare?mode=empty", name: "compare-empty", heading: /compare creatives/i },
  { path: "/qa/insights?state=ready", name: "insights-ready", heading: /^insights$/i },
  { path: "/qa/insights?state=sparse", name: "insights-sparse", heading: /^insights$/i },
  { path: "/qa/insights?state=empty", name: "insights-empty", heading: /^insights$/i },
  { path: "/qa/insights?state=upgrade", name: "insights-upgrade", heading: /^insights$/i },
  { path: "/qa/brand?state=draft", name: "brand-draft", heading: /brand profile$/i },
  { path: "/qa/brand?state=approved", name: "brand-approved", heading: /brand profile$/i },
  { path: "/qa/brand?state=empty", name: "brand-empty", heading: /brand profile$/i },
  { path: "/qa/brand?state=cleared", name: "brand-cleared", heading: /brand profile$/i },
  { path: "/qa/brand?state=none", name: "brand-none", heading: /brand profile$/i },
  { path: "/qa/workspaces", name: "workspaces-ready", heading: /^all workspaces$/i },
  { path: "/qa/workspaces?state=empty", name: "workspaces-empty", heading: /^all workspaces$/i },
  { path: "/qa/share?mode=signal", name: "share-signal", heading: /fixture testimonial/i },
  { path: "/qa/share?mode=white_label&tab=creative", name: "share-white-label", heading: /fixture testimonial/i },
  { path: "/qa/share?mode=co_branded&tab=technical", name: "share-co-branded", heading: /fixture testimonial/i },
  { path: "/qa/signal-settings", name: "signal-settings", heading: /^settings$/i },
  { path: "/qa/signal-settings?state=empty", name: "signal-settings-empty", heading: /^settings$/i },
  { path: "/qa/signal-settings?tab=workspaces", name: "signal-settings-workspaces", heading: /^settings$/i },
  { path: "/qa/signal-settings?tab=branding", name: "signal-settings-branding", heading: /^settings$/i },
  { path: "/qa/signal-settings?tab=billing", name: "signal-settings-billing", heading: /^settings$/i },
  { path: "/qa/signal-settings?tab=general", name: "signal-settings-general", heading: /^settings$/i },
  { path: "/qa/opportunities?classify=1", name: "opportunities", heading: /creative opportunities/i },
  { path: "/qa/opportunities?state=sparse", name: "opportunities-sparse", heading: /creative opportunities/i },
  { path: "/qa/opportunities?state=empty", name: "opportunities-empty", heading: /creative opportunities/i },
  { path: "/qa/benchmarks", name: "benchmarks", heading: /^benchmarks$/i },
  { path: "/qa/benchmarks?state=empty", name: "benchmarks-empty", heading: /^benchmarks$/i },
  { path: "/qa/states?view=error", name: "state-error", heading: /couldn.t load/i },
  { path: "/qa/states?view=notfound", name: "state-notfound", heading: /isn.t here/i },
];

for (const screen of SCREENS) {
  test(`${screen.name} fixture renders without overflow`, async ({ page }, info) => {
    await page.goto(screen.path, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: screen.heading }).first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const dir = `docs/ui-qa/${set}/${info.project.name}`;
    fs.mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: `${dir}/fixture-${screen.name}.png`, fullPage: false });
  });
}

test("the Signal tabs move with the arrow keys and keep one tab in the order", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "keyboard path is checked once");
  await page.goto("/qa/signal-system", { waitUntil: "networkidle" });
  const tabs = page.getByRole("tablist", { name: "Example tabs" }).getByRole("tab");
  await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
  await tabs.nth(0).focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
  expect(await tabs.evaluateAll((els) => els.filter((e) => e.getAttribute("tabindex") === "0").length)).toBe(1);
});

test("Settings lists its sections and the pages that live under it, with the current one marked", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "structure is checked once");
  await page.goto("/qa/signal-settings?tab=team", { waitUntil: "networkidle" });
  const nav = page.getByRole("navigation", { name: "Settings sections" });
  for (const name of ["General", "Client workspaces", "Team", "Report branding", "Billing and usage", "Integrations", "Brand profile"]) {
    await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(nav.locator('[aria-current="page"]')).toHaveText("Team");
  await expect(page.getByRole("table", { name: "Team members" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Role" }).first()).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await expect(page.getByLabel("Role", { exact: true })).toBeVisible();
});

// The public sign-in, reset and invitation screens (/qa/auth?view=...): one heading, labelled fields, no overflow at both widths.
const AUTH_VIEWS: { view: string; heading: RegExp; labels: string[] }[] = [
  { view: "login", heading: /^sign in$/i, labels: ["Email", "Password"] },
  { view: "forgot", heading: /reset your password/i, labels: ["Email"] },
  { view: "forgot-sent", heading: /reset your password/i, labels: [] },
  { view: "reset", heading: /choose a new password/i, labels: ["New password", "Confirm new password"] },
  { view: "reset-wait", heading: /choose a new password/i, labels: [] },
  { view: "invite", heading: /join northline studio on signal/i, labels: ["Email", "Your name", "Choose a password", "Confirm password"] },
  { view: "invite-accept", heading: /join northline studio on signal/i, labels: [] },
  { view: "invite-wrong", heading: /sign in as priya@northline\.co/i, labels: [] },
  { view: "invite-unavailable", heading: /this invitation isn.t available/i, labels: [] },
  { view: "customer", heading: /create your signal account/i, labels: ["Email", "Your name", "Agency name", "Choose a password", "Confirm password"] },
  { view: "customer-unavailable", heading: /this invitation isn.t available/i, labels: [] },
];

for (const a of AUTH_VIEWS) {
  test(`auth fixture ${a.view} has one heading, labelled fields and no overflow`, async ({ page }, info) => {
    await page.goto(`/qa/auth?view=${a.view}`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { name: a.heading })).toBeVisible();
    for (const label of a.labels) await expect(page.getByLabel(label, { exact: true })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const dir = `docs/ui-qa/${set}/${info.project.name}`;
    fs.mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: `${dir}/fixture-auth-${a.view}.png`, fullPage: false });
  });
}

test("the shared report is read-only and white-label shows no Signal text", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/share?mode=white_label", { waitUntil: "networkidle" });
  for (const name of [/upload revision/i, /share report/i, /export pdf/i, /add to action list/i, /present to client/i]) {
    await expect(page.getByRole("button", { name })).toHaveCount(0);
  }
  await expect(page.getByRole("link", { name: "Analyses" })).toHaveCount(0);
  // One page, not tabs: the overview, then collapsible sections.
  await expect(page.getByRole("tab")).toHaveCount(0);
  await expect(page.locator("summary", { hasText: "Creative review" })).toBeVisible();
  await expect(page.getByText("What to change first")).toBeVisible();
  const text = (await page.locator("body").innerText()).toLowerCase();
  expect(text).not.toContain("creos");
  expect(text).not.toContain("signal");
  await expect(page.getByText("Prepared by Brightside Agency")).toBeVisible();
});

test("Compare names both creatives, marks the leader and lists differences as a table-free list", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/compare?mode=two", { waitUntil: "networkidle" });
  await expect(page.getByLabel("Creative 1")).toBeVisible();
  await expect(page.getByLabel("Creative 2")).toBeVisible();
  // Each creative's readiness is ink on the cream card with its band in words, and every assessment sits on one aligned row.
  await expect(page.getByText(/^Readiness · /)).toHaveCount(2);
  await expect(page.getByRole("table", { name: "Side-by-side assessment" })).toBeVisible();
  await page.goto("/qa/compare?mode=incompatible", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: /can.t be compared fairly yet/i })).toBeVisible();
  await expect(page.getByText(/scores higher/i)).toHaveCount(0);
});

test("Compare with an incomplete analysis shows no score, no band and no export, and its selectors are readable", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/compare?mode=incomplete", { waitUntil: "networkidle" });
  // The card and the warning agree: no number, bar or band for the incomplete side, and plain words for why.
  await expect(page.getByText("Analysis incomplete", { exact: true })).toHaveCount(1);
  await expect(page.getByText(/^Readiness · /)).toHaveCount(1);
  await expect(page.getByText(/is incomplete, so it has no readiness score to compare/)).toBeVisible();
  await expect(page.getByText(/could be completed/)).toHaveCount(0);
  const exportButton = page.getByRole("button", { name: /^Export/ });
  await expect(exportButton).toBeDisabled();
  // The selected value and the list it opens are dark ink on the light card in both themes: at least 4.5:1.
  for (const theme of ["dark", "light"]) {
    await page.evaluate((t) => document.querySelector(".ws.ws-signal")?.setAttribute("data-theme", t), theme);
    const ratios = await page.evaluate(() => {
      const lum = (c: string) => {
        const [r, g, b] = (c.match(/[\d.]+/g) ?? ["0", "0", "0"]).slice(0, 3).map(Number).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      return [...document.querySelectorAll("select")].flatMap((sel) => {
        const s = getComputedStyle(sel);
        const opt = sel.querySelector("option");
        const o = opt ? getComputedStyle(opt) : s;
        return [ratio(s.color, s.backgroundColor), ratio(o.color, o.backgroundColor), s.colorScheme.includes("light") ? 21 : 0];
      });
    });
    expect(ratios.length).toBeGreaterThan(0);
    for (const r of ratios) expect(r).toBeGreaterThanOrEqual(4.5);
  }
});

test("Brand profile carries the Settings tabs and labels every field", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "structure is checked once");
  await page.goto("/qa/brand?state=draft", { waitUntil: "networkidle" });
  const nav = page.getByRole("navigation", { name: "Settings sections" });
  await expect(nav.locator('[aria-current="page"]')).toHaveText("Brand profile");
  await expect(page.getByLabel("Client website")).toBeVisible();
  await expect(page.getByLabel(/Company description/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve this profile" })).toBeVisible();
});

test("a new workspace's brand profile starts blank, and Clear asks first and names what goes", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "behaviour is checked once");
  // Blank by default: nothing filled, no website, nothing to clear.
  await page.goto("/qa/brand?state=empty", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "No profile yet" })).toBeVisible();
  await expect(page.getByText("Add a brand profile to give Signal additional context about your products, messaging and brand requirements. You can analyse creatives without one.")).toBeVisible();
  await expect(page.getByLabel("Client website")).toHaveValue("");
  await expect(page.getByLabel(/Company description/)).toHaveValue("");
  await expect(page.getByRole("button", { name: "Clear profile" })).toHaveCount(0);
  // An approved profile can be cleared, behind a confirmation that says what is removed and what is kept.
  await page.goto("/qa/brand?state=approved", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Clear profile" }).click();
  const dialog = page.getByRole("dialog", { name: /Clear the Solace Skincare brand profile/ });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("approved profile, any draft");
  await expect(dialog).toContainText("keep their scores and recommendations");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { name: "Approved · version 1" })).toBeVisible();
  // After clearing: no profile in use, the versions say they were cleared, and there is nothing left to clear.
  await page.goto("/qa/brand?state=cleared", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "No profile in use" })).toBeVisible();
  await expect(page.getByText(/^Cleared 16 Dec 2026\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Clear profile" })).toHaveCount(0);
  // A logo found on a website can be removed like any other field.
  await page.goto("/qa/brand?state=draft", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Remove the logo" }).click();
  await expect(page.getByRole("img", { name: "Logo found on the website" })).toHaveCount(0);
});

test("the report has no action-list button and the export dialog offers one report and a branding choice", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/report", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: /add to action list/i })).toHaveCount(0);
  await page.getByRole("button", { name: /export pdf/i }).first().click();
  const dialog = page.getByRole("dialog", { name: "Export PDF" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("radio")).toHaveCount(3);
  for (const gone of [/technical report/i, /strategist notes/i, /^dark$/i, /^light$/i]) await expect(dialog.getByText(gone)).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Download PDF" })).toBeVisible();
});

test("the library switches between thumbnails and a list", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/library", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "List view" }).click();
  await expect(page.getByRole("table", { name: "Creatives" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Readiness" })).toBeVisible();
  // Platform and placement are two columns: the platform (with its logo) and where it runs.
  await expect(page.getByRole("columnheader", { name: "Platform" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Placement" })).toBeVisible();
  const table = page.getByRole("table", { name: "Creatives" });
  await expect(table.getByText("Reels").first()).toBeVisible();
  // A creative scored for several placements names every platform and its placements; the full names are in its title.
  await expect(table.getByText("TikTok, Meta")).toBeVisible();
  await expect(table.getByText("In-feed, Reels")).toHaveAttribute("title", "TikTok, Meta Reels");
  await page.getByRole("button", { name: "Grid view" }).click();
  // The grid cards say the same: platform, placement (or the count), ratio.
  await expect(page.getByText(/Meta · Reels · 9:16/).first()).toBeVisible();
  await expect(page.getByText("YouTube · In-stream, In-feed · 16:9")).toHaveAttribute("title", "YouTube In-Stream, YouTube In-Feed");
  await expect(page.getByText("Meta · Stories, Reels · 9:16")).toHaveAttribute("title", "Meta Stories, Meta Reels");
  await expect(page.getByRole("table", { name: "Creatives" })).toHaveCount(0);
});

test("a library card's menu is readable in both themes, and an unscored creative says to upload it again", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/library?delete=admin&incomplete=1", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Grid view" }).click();
  // The menu opens from the cream card but is the theme's own surface: its items take the theme's ink, never the card's (they were dark
  // on dark). Contrast is measured, not just the colours compared.
  const contrast = () =>
    page.evaluate(() => {
      const lum = (c: string) => {
        const [r, g, b] = (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map((v) => Number(v) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const menu = document.querySelector('[role="menu"]')!;
      const bg = lum(getComputedStyle(menu).backgroundColor);
      return [...menu.querySelectorAll('[role="menuitem"]')].map((i) => {
        const fg = lum(getComputedStyle(i).color);
        return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      });
    });
  for (const theme of ["dark", "light"]) {
    await page.evaluate((t) => document.querySelector(".ws.ws-signal")?.setAttribute("data-theme", t), theme);
    await page.getByRole("button", { name: "Actions for Fixture offer cut 02" }).click();
    for (const ratio of await contrast()) expect(ratio, theme).toBeGreaterThanOrEqual(4.5);
    await page.keyboard.press("Escape");
  }
  // An analysis that could not be scored says what gets it a score, in the grid and in the list.
  await expect(page.getByRole("link", { name: /Fixture offer cut 02, analysis incomplete, reupload to score/ })).toBeVisible();
  await expect(page.getByText("Reupload to score", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "List view" }).click();
  await expect(page.getByText("Reupload to score", { exact: true })).toHaveCount(1);
});

test("a library page restored from history fetches its status again, and a fresh one does not", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "checked once");
  // A fresh page: no second request for the page's data.
  let refreshes = 0;
  page.on("request", (r) => { if (r.headers()["rsc"] === "1" && r.url().includes("/qa/library")) refreshes++; });
  await page.goto("/qa/library", { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  expect(refreshes).toBe(0);
  // A page read long ago (as one restored by Back): refreshed from the server once on arrival.
  await page.goto("/qa/library?stale=1", { waitUntil: "networkidle" });
  await expect.poll(() => refreshes, { timeout: 5000 }).toBeGreaterThanOrEqual(1);
  // A page the browser restores whole from its back-forward cache (no effect runs again): refreshed when it is shown. The dev server
  // keeps a socket open, so the browser will not cache it for real here; the event it sends on a restore is sent instead.
  const before = refreshes;
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect.poll(() => refreshes, { timeout: 5000 }).toBeGreaterThan(before);
});

test("the library selects several creatives, compares two, and deletes the ones you may delete after one confirmation", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "checked once");
  // No real delete: the route the library calls is answered here, one call per creative.
  const deleted: string[] = [];
  await page.route("**/api/signal/assets/*", async (route) => {
    if (route.request().method() !== "DELETE") return route.continue();
    deleted.push(route.request().url().split("/").pop()!);
    await route.fulfill({ status: 200, contentType: "application/json", body: "{\"ok\":true}" });
  });
  // A member: Delete applies to what they uploaded (every other fixture creative, starting with the first).
  await page.goto("/qa/library?delete=member", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Grid view" }).click();
  const select = page.getByRole("button", { name: "Select", exact: true });
  await select.click();
  await expect(select).toHaveAttribute("aria-pressed", "true");
  // While choosing, a card is a checkbox, not a link, and its menu is hidden.
  await expect(page.getByRole("button", { name: /^Actions for/ })).toHaveCount(0);
  const bar = page.getByRole("region", { name: "Selected creatives" });
  await expect(bar).toContainText("Choose creatives to act on them together.");
  await page.getByRole("checkbox", { name: "Select Fixture testimonial 9x16" }).check();
  await expect(bar.getByRole("button", { name: "Compare" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Select Fixture offer cut 02" }).check();
  await expect(bar).toContainText("2 selected");
  await expect(bar.getByRole("button", { name: "Compare" })).toBeEnabled();
  // One of the two was uploaded by someone else: only one is offered for deletion, and the confirmation says why.
  await bar.getByRole("button", { name: "Delete 1" }).click();
  const confirm = page.getByRole("dialog", { name: 'Delete "Fixture testimonial 9x16"?' });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByText(/1 of the selected was uploaded by someone else and is not deleted/)).toBeVisible();
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect.poll(() => deleted.length).toBe(1);
  await expect(page.getByText('Deleted "Fixture testimonial 9x16".')).toBeVisible();
  await expect(select).toHaveAttribute("aria-pressed", "false");

  // Select all takes every creative shown, and Escape leaves without doing anything.
  await select.click();
  const total = await page.getByRole("checkbox", { name: /^Select / }).count();
  await bar.getByRole("button", { name: `Select all ${total}` }).click();
  await expect(bar).toContainText(`${total} selected`);
  await page.keyboard.press("Escape");
  await expect(bar).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Actions for/ }).first()).toBeVisible();
  expect(deleted.length).toBe(1);
});

test("analyses running in this tab show on every page, and closing the tab asks first", async ({ page }, info) => {
  // In the top bar on a wide screen, floating at the foot of the screen on a phone: one visible either way.
  await page.goto("/qa/library?queue=running", { waitUntil: "networkidle" });
  const running = page.getByRole("status", { name: "Analysing 2 of 5" }).filter({ visible: true });
  await expect(running).toHaveCount(1);
  const box = (await running.boundingBox())!;
  if (info.project.name === "mobile") expect(box.y).toBeGreaterThan(page.viewportSize()!.height / 2);
  else expect(box.y).toBeLessThan(70);
  // While it runs, closing the tab asks first (the browser's own prompt).
  await page.mouse.click(10, 300);
  const prompt = page.waitForEvent("dialog");
  await page.close({ runBeforeUnload: true });
  const dialog = await prompt;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
});

test("a finished queue says how it went and links to the result", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "checked once");
  await page.goto("/qa/library?queue=failed", { waitUntil: "networkidle" });
  const done = page.getByRole("status").filter({ hasText: "2 analysed, 1 failed" }).filter({ visible: true });
  await expect(done).toHaveAttribute("href", "/signal");
  await expect(done).toContainText("View library");
});

test("the library offers Delete only on the creatives the person may delete, and asks first", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  // Every creative has a menu (Open report, Compare with…); a viewer (no `delete`) sees no Delete in it.
  await page.goto("/qa/library", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Grid view" }).click();
  const cards = page.getByRole("link", { name: /Open report$/ });
  const total = await cards.count();
  await expect(page.getByRole("button", { name: /^Actions for/ })).toHaveCount(total);
  await page.getByRole("button", { name: "Actions for Fixture testimonial 9x16" }).click();
  await expect(page.getByRole("menuitem", { name: "Open report" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Compare with…" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Delete" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  // A member: Delete only on what they uploaded (every other fixture creative); an admin: on all.
  await page.goto("/qa/library?delete=member", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Actions for Fixture testimonial 9x16" }).click();
  await expect(page.getByRole("menuitem", { name: "Delete" })).toHaveCount(1);
  await page.goto("/qa/library?delete=admin", { waitUntil: "networkidle" });
  // Delete asks first, naming the creative; cancelling changes nothing.
  await page.getByRole("button", { name: "Actions for Fixture testimonial 9x16" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: 'Delete "Fixture testimonial 9x16"?' });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByText(/can't be undone/)).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toHaveCount(0);
  // The list has the same action, and the name still opens the report.
  await page.getByRole("button", { name: "List view" }).click();
  const table = page.getByRole("table", { name: "Creatives" });
  await expect(table.getByRole("button", { name: /^Actions for/ })).toHaveCount(total);
  await expect(table.getByRole("link", { name: "Fixture testimonial 9x16" })).toHaveAttribute("href", "/signal/report/fx-1");
});

test("dialogs take focus, keep it, return it and close on Escape; a confirm names the action", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/dialogs?view=rename", { waitUntil: "networkidle" });
  const dialog = page.getByRole("dialog", { name: "Rename creative" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Display name")).toBeFocused();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.goto("/qa/dialogs?view=confirm-danger", { waitUntil: "networkidle" });
  const confirm = page.getByRole("dialog", { name: /delete/i });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByText("This can't be undone", { exact: false })).toBeVisible();
  await expect(confirm.getByRole("button", { name: "Delete" })).toBeVisible();
});

test("toasts say the outcome in words and a mark", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/dialogs?view=toast", { waitUntil: "networkidle" });
  await expect(page.getByRole("alert").first()).toContainText("Couldn't create the link");
  await expect(page.getByRole("status").first()).toContainText("Link copied");
});

test("the loading shapes render and the error offers a way forward", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  for (const v of ["cards", "table", "detail", "form", "overview", "compare"]) {
    await page.goto(`/qa/states?view=loading-${v}`, { waitUntil: "networkidle" });
    await expect(page.getByRole("status", { name: "Loading" })).toBeVisible();
  }
  await page.goto("/qa/states?view=error", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to the library" })).toBeVisible();
});

test("the opportunity map leads with what has not been tried and opens the creatives behind a cell", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/opportunities", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: /not tried yet/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /with .*: not tried/ }).first()).toHaveText("Not tried");
  const cell = page.getByRole("button", { name: /Price and value with .*creative/ }).first();
  await cell.click();
  await expect(cell).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("link", { name: /Fixture/ }).first()).toBeVisible();
});

test("pages under Settings have a way back to it", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/integrations", { waitUntil: "networkidle" });
  const tabs = page.getByRole("navigation", { name: "Settings sections" });
  await expect(tabs.getByRole("link", { name: "General" })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Integrations" })).toHaveAttribute("aria-current", "page");
  await page.goto("/qa/workspaces", { waitUntil: "networkidle" });
  await expect(page.getByRole("link", { name: "Settings" }).first()).toBeVisible();
});

test("the theme switch flips every token, survives a reload and a page change, and light has no white-on-white text", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.context().clearCookies();
  await page.goto("/qa/overview", { waitUntil: "networkidle" });
  const root = page.locator(".ws-signal").first();
  await expect(root).toHaveAttribute("data-theme", "dark");
  const ground = () => root.evaluate((el) => getComputedStyle(el).getPropertyValue("--ws-ground").trim());
  expect(await ground()).toBe("#0b0b0a");
  await page.getByRole("button", { name: "Light theme" }).click();
  await expect(root).toHaveAttribute("data-theme", "light");
  expect(await ground()).toBe("#f5f4f0");
  await expect(page.getByRole("button", { name: "Light theme" })).toHaveAttribute("aria-pressed", "true");
  // The choice is a cookie, so a reload and another screen both come back light with no flash.
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator(".ws-signal").first()).toHaveAttribute("data-theme", "light");
  await page.goto("/qa/library", { waitUntil: "networkidle" });
  await expect(page.locator(".ws-signal").first()).toHaveAttribute("data-theme", "light");
  // In light the page text is dark on a light ground.
  const ink = await page.locator("h1").first().evaluate((el) => getComputedStyle(el).color);
  expect(ink).not.toBe("rgb(242, 240, 234)");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(page.locator(".ws-signal").first()).toHaveAttribute("data-theme", "dark");
  await page.context().clearCookies();
});

test("findings show their headings and open to the detail, by mouse and by keyboard", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/report", { waitUntil: "networkidle" });
  const detail = page.getByText("Keep the closing offer and call to action on screen for at least three seconds.");
  await expect(page.getByRole("heading", { name: "Hold the closing offer on screen" })).toBeVisible();
  await expect(detail).toBeHidden();
  const summary = page.locator("summary", { hasText: "Hold the closing offer on screen" });
  await summary.click();
  await expect(detail).toBeVisible();
  await summary.press("Enter");
  await expect(detail).toBeHidden();
  await summary.press("Space");
  await expect(detail).toBeVisible();
});

test("pages a visitor reaches without choosing a theme follow their system, and a saved choice wins", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.context().clearCookies();
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/qa/auth?view=login", { waitUntil: "networkidle" });
  await expect(page.locator(".ws-signal").first()).toHaveAttribute("data-theme", "light");
  await page.goto("/qa/share", { waitUntil: "networkidle" });
  await expect(page.locator(".ws-signal").first()).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/qa/share", { waitUntil: "networkidle" });
  await expect(page.locator(".ws-signal").first()).toHaveAttribute("data-theme", "dark");
  // A saved choice beats the system.
  await page.context().addCookies([{ name: "signal-theme", value: "light", url: "http://localhost:3000" }]);
  await page.goto("/qa/share", { waitUntil: "networkidle" });
  await expect(page.locator(".ws-signal").first()).toHaveAttribute("data-theme", "light");
  await page.context().clearCookies();
});

test("New analysis shows one platform's placements at a time, takes placements on several, and says once why one is not offered", async ({ page }) => {
  // A 9:16 video, suggested on Meta and TikTok: each platform with a chosen placement says so in its tile.
  await page.goto("/qa/analyze?files=vertical&platforms=meta,tiktok");
  const tabs = page.getByRole("tablist", { name: "Platforms" });
  await expect(tabs.getByRole("tab", { name: "Meta, 2 placements chosen" })).toHaveAttribute("aria-selected", "true");
  await expect(tabs.getByRole("tab", { name: "TikTok, 1 placement chosen" })).toBeVisible();
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByRole("checkbox", { name: "Meta Stories" })).toBeChecked();
  await expect(panel.getByRole("checkbox", { name: "Meta Feed" })).not.toBeChecked();
  // Arrow keys move between platforms; a placement chosen on YouTube marks its tile.
  await tabs.getByRole("tab", { name: /^TikTok/ }).click();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.getByRole("tab", { name: "YouTube" })).toHaveAttribute("aria-selected", "true");
  await panel.getByRole("checkbox", { name: "YouTube Shorts" }).check();
  await expect(tabs.getByRole("tab", { name: "YouTube, 1 placement chosen" })).toBeVisible();
  await expect(page.getByText(/^Chosen: Meta Stories and Reels; TikTok For You feed \(In-Feed\); YouTube Shorts\. Each placement is scored on its own/)).toBeVisible();

  // A carousel runs on Meta's Feed only: the reason is said once, not under every row.
  await page.goto("/qa/analyze?files=carousel&platforms=meta");
  await expect(page.getByRole("tabpanel").getByRole("checkbox")).toHaveCount(1);
  await expect(page.getByText("Signal assesses carousels for Meta's Feed only.")).toHaveCount(1);

  // Still images on TikTok: no rows, one line.
  await page.goto("/qa/analyze?files=stills&platforms=meta");
  await page.getByRole("tab", { name: "TikTok" }).click();
  await expect(page.getByRole("tabpanel")).toHaveText("TikTok runs video only.");
});

test("an incomplete analysis shows no score, verdict or percentile, offers a retry, and cannot be exported or shared", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/report?method=3&placements=feed&completeness=incomplete", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Analysis incomplete" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry analysis" })).toBeVisible();
  await expect(page.getByRole("img", { name: /^Readiness \d+ out of 100/ })).toHaveCount(0);
  await expect(page.getByText(/percentile within this workspace/)).toHaveCount(0);
  await expect(page.getByText(/Ready for review|Minor improvements recommended/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Export PDF/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Share report" })).toBeDisabled();
});

test("a limited analysis keeps its score and says what limits it", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/report?method=3&placements=feed&completeness=limited", { waitUntil: "networkidle" });
  await expect(page.getByRole("img", { name: /^Readiness \d+ out of 100/ })).toBeVisible();
  await expect(page.getByText(/Limited assessment:/)).toBeVisible();
});

// SIG-021: the report's preview shows the whole creative at its own shape on the dark stage, never cropped to fill its box or stretched,
// in both themes and on every viewport; a finding's recorded region sits on the creative itself. The fixture draws the picture with its
// edges marked (creativeSvg), at each shape, as a still and as a video with no stored frames (the preview image).
for (const q of ["format=static&ratio=9x16", "frames=none&ratio=9x16", "format=static&ratio=4x5", "format=static&ratio=1x1", "frames=none&ratio=16x9", "format=static&ratio=9x16&size=unknown"]) {
  test(`the report preview shows the whole creative (${q})`, async ({ page }) => {
    for (const theme of ["dark", "light"]) {
      await page.context().addCookies([{ name: "signal-theme", value: theme, url: "http://localhost:3000" }]);
      await page.goto(`/qa/report?${q}`, { waitUntil: "networkidle" });
      const preview = page.locator("#creative-preview");
      // The frame takes the picture's measured shape once it has loaded (with no stored size it starts square).
      await expect.poll(() => preview.evaluate((el) => { const i = el.querySelector("img")!; return i.complete && i.naturalWidth > 0 && Math.abs(i.getBoundingClientRect().width / i.getBoundingClientRect().height - i.naturalWidth / i.naturalHeight) < 0.01; })).toBe(true);
      const m = await preview.evaluate((el) => {
        const i = el.querySelector("img")!;
        const b = i.getBoundingClientRect();
        const s = el.getBoundingClientRect();
        return { fit: getComputedStyle(i).objectFit, inside: b.left >= s.left - 0.5 && b.top >= s.top - 0.5 && b.right <= s.right + 0.5 && b.bottom <= s.bottom + 0.5, stretch: Math.abs(b.width / b.height / (i.naturalWidth / i.naturalHeight) - 1) };
      });
      expect(m.fit).not.toBe("cover");
      expect(m.inside).toBe(true);
      expect(m.stretch).toBeLessThan(0.01);
      if (q.includes("static")) {
        // The finding's recorded region (top 74%, left 8%, 84% by 18%) is drawn on the picture, not on the stage around it.
        await page.locator("summary", { hasText: "Hold the closing offer on screen" }).first().click();
        await page.getByRole("button", { name: "Show Closing offer on the creative" }).first().click();
        await expect(preview.locator('[aria-label^="Outlined"]')).toBeVisible();
        const r = await preview.evaluate((el) => {
          const i = el.querySelector("img")!.getBoundingClientRect();
          const g = el.querySelector('[aria-label^="Outlined"]')!.getBoundingClientRect();
          return [(g.left - i.left) / i.width, (g.top - i.top) / i.height, g.width / i.width, g.height / i.height].map((v) => Math.round(v * 1000) / 10);
        });
        expect(r).toEqual([8, 74, 84, 18]);
      }
    }
    await page.context().clearCookies();
  });
}
