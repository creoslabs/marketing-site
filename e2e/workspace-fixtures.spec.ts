import { expect, test } from "@playwright/test";
import fs from "node:fs";

// The platform admin and product analytics screens on made-up data (/qa/admin, /qa/analytics; development only, no session, database or
// PostHog): each renders its heading, the shared admin tab strip, no horizontal overflow, and a screenshot per viewport.
test.use({ storageState: { cookies: [], origins: [] } });
const set = process.env.SHOT_SET ?? "after";

const SCREENS: { path: string; name: string; heading: RegExp }[] = [
  { path: "/qa/workspace", name: "workspace-home", heading: /good afternoon, alex/i },
  { path: "/qa/workspace?state=warn", name: "workspace-home-notices", heading: /good afternoon, alex/i },
  { path: "/qa/workspace?state=empty", name: "workspace-home-empty", heading: /good afternoon, alex/i },
  { path: "/qa/workspace?state=soon", name: "workspace-home-outlier-soon", heading: /good afternoon, alex/i },
  { path: "/qa/workspace?state=unavailable", name: "workspace-home-unavailable", heading: /good afternoon, alex/i },
  { path: "/qa/billing", name: "billing", heading: /billing and subscriptions/i },
  { path: "/qa/billing?state=customer", name: "billing-outlier-soon", heading: /billing and subscriptions/i },
  { path: "/qa/billing?state=none", name: "billing-no-plan", heading: /billing and subscriptions/i },
  { path: "/qa/billing?state=choose", name: "billing-stripe-choose", heading: /billing and subscriptions/i },
  { path: "/qa/billing?state=subscribed", name: "billing-stripe-subscribed", heading: /billing and subscriptions/i },
  { path: "/qa/billing?state=success", name: "billing-stripe-success", heading: /billing and subscriptions/i },
  { path: "/qa/billing?state=changed", name: "billing-stripe-changed", heading: /billing and subscriptions/i },
  { path: "/qa/billing?state=cancelling", name: "billing-stripe-cancelling", heading: /billing and subscriptions/i },
  { path: "/qa/billing?state=pastdue", name: "billing-stripe-pastdue", heading: /billing and subscriptions/i },
  { path: "/qa/billing?state=lapsed", name: "billing-stripe-lapsed", heading: /billing and subscriptions/i },
  { path: "/qa/billing?state=member", name: "billing-stripe-member", heading: /billing and subscriptions/i },
  { path: "/qa/team", name: "team", heading: /your team/i },
  { path: "/qa/account", name: "account", heading: /your account/i },
  { path: "/qa/workspace-integrations", name: "workspace-integrations", heading: /^integrations$/i },
  { path: "/qa/admin?tab=accounts", name: "admin-accounts", heading: /^customers$/i },
  { path: "/qa/admin?tab=invitations", name: "admin-invitations", heading: /^customers$/i },
  { path: "/qa/admin?tab=activity", name: "admin-activity", heading: /^customers$/i },
  { path: "/qa/admin?tab=lookup", name: "admin-lookup", heading: /^customers$/i },
  { path: "/qa/analytics", name: "analytics-30", heading: /^product analytics$/i },
  { path: "/qa/analytics?range=7", name: "analytics-7", heading: /^product analytics$/i },
  { path: "/qa/analytics?state=failed", name: "analytics-failed", heading: /^product analytics$/i },
  { path: "/qa/analytics?state=setup", name: "analytics-setup", heading: /^product analytics$/i },
  { path: "/qa/analytics/outlier", name: "analytics-outlier-30", heading: /^product analytics$/i },
  { path: "/qa/analytics/outlier?state=empty", name: "analytics-outlier-empty", heading: /^product analytics$/i },
  { path: "/qa/analytics/outlier?state=failed", name: "analytics-outlier-failed", heading: /^product analytics$/i },
];

for (const screen of SCREENS) {
  test(`${screen.name} fixture renders without overflow`, async ({ page }, info) => {
    await page.goto(screen.path, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: screen.heading, level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const dir = `docs/ui-qa/${set}/${info.project.name}`;
    fs.mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: `${dir}/fixture-${screen.name}.png`, fullPage: false });
  });
}

test("Admin lists its sections and Product analytics in one strip, with labelled controls", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "structure is checked once");
  await page.goto("/qa/admin?tab=invitations", { waitUntil: "networkidle" });
  const nav = page.getByRole("navigation", { name: "Admin sections" });
  for (const name of ["Accounts", "Invitations", "Activity", "Analytics lookup", "Product analytics"]) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
  await expect(nav.locator('[aria-current="page"]')).toHaveText("Invitations");
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Plan", { exact: true })).toBeVisible();
  await page.goto("/qa/admin?tab=accounts", { waitUntil: "networkidle" });
  await expect(page.getByRole("table", { name: "Accounts" })).toBeVisible();
  await expect(page.getByLabel("Plan for Northline Studio")).toBeVisible();
  await expect(page.getByLabel("Monthly limit for Northline Studio")).toBeVisible();
});

test("Product analytics keeps the table behind every chart and the range controls", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "structure is checked once");
  await page.goto("/qa/analytics", { waitUntil: "networkidle" });
  await expect(page.getByRole("navigation", { name: "Date range" }).locator('[aria-current="page"]')).toHaveText("30 days");
  await page.getByRole("group", { name: "People active each day: view" }).getByRole("button", { name: "Table" }).click();
  await expect(page.getByRole("table").first()).toBeVisible();
});

test("Product analytics switches between Signal and Outlier, keeping the range per product", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "structure is checked once");
  await page.goto("/qa/analytics", { waitUntil: "networkidle" });
  const product = page.getByRole("navigation", { name: "Product" });
  await expect(product.locator('[aria-current="page"]')).toHaveText("Signal");
  await product.getByRole("link", { name: "Outlier" }).click();
  await expect(page).toHaveURL(/\/qa\/analytics\/outlier$/);
  await expect(product.locator('[aria-current="page"]')).toHaveText("Outlier");
  await expect(page.getByText("How people and organisations use Outlier")).toBeVisible();
  await page.getByRole("navigation", { name: "Date range" }).getByRole("link", { name: "7 days" }).click();
  await expect(page).toHaveURL(/\/qa\/analytics\/outlier\?range=7$/);
  await page.getByRole("group", { name: "Screens visited: view" }).getByRole("button", { name: "Table" }).click();
  await expect(page.getByRole("rowheader", { name: "Post pages" })).toBeVisible();
});

test("the workspace home shows each product once with its own actions, and notices as notes", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/workspace?state=warn", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Signal", level: 3 })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Open Signal" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: /Signal analyses used this month/ })).toBeVisible();
  await expect(page.getByRole("note")).toHaveCount(2);
  await page.goto("/qa/workspace?state=unavailable", { waitUntil: "networkidle" });
  await expect(page.getByText(/data couldn.t be read just now/)).toBeVisible();
});

test("Outlier shows as coming soon with a disabled button and no way in", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/workspace?state=soon", { waitUntil: "networkidle" });
  const outlier = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Outlier", level: 3 }) });
  await expect(outlier.getByText("Coming soon").first()).toBeVisible();
  await expect(outlier.getByRole("button", { name: "Coming soon" })).toBeDisabled();
  await expect(outlier.getByRole("link")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open Outlier" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open Signal" })).toBeVisible();
});

test("Billing shows Outlier as coming soon to customers, and every workspace page carries the Signal look", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "content is checked once");
  await page.goto("/qa/billing?state=customer", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "Coming soon" })).toBeDisabled();
  await expect(page.getByRole("link", { name: "Ask about Outlier" })).toHaveCount(0);
  // The workspace pages use the same palette as Signal: the shell skin and the v2 dark ground (#0b0b0a, was graphite #101112 before the rebuild).
  for (const path of ["/qa/workspace", "/qa/billing", "/qa/team", "/qa/account", "/qa/admin"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    expect(await page.locator(".ws-signal").first().evaluate((el) => getComputedStyle(el).getPropertyValue("--ws-ground").trim())).toBe("#0b0b0a");
    await expect(page.locator('[data-skin="signal"]').first()).toBeVisible();
  }
});

test("Account rows are labelled and editing opens a form with Save and Cancel", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "interaction is checked once");
  await page.goto("/qa/account", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Edit" }).first().click();
  await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveCount(0);
});
