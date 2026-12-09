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
  { path: "/qa/signal-settings", name: "signal-settings", heading: /team and permissions/i },
  { path: "/qa/signal-settings?state=empty", name: "signal-settings-empty", heading: /team and permissions/i },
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
  await page.goto("/qa/signal-settings", { waitUntil: "networkidle" });
  const tabs = page.getByRole("tab");
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await tabs.nth(1).focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Home");
  await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toBeVisible();
  expect(await tabs.evaluateAll((els) => els.filter((e) => e.getAttribute("tabindex") === "0").length)).toBe(1);
});

test("Signal field and table primitives expose names and roles", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "structure is checked once");
  await page.goto("/qa/signal-settings", { waitUntil: "networkidle" });
  await expect(page.getByRole("table", { name: "Team members" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Role" })).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await expect(page.getByLabel("Role", { exact: true })).toBeVisible();
});
