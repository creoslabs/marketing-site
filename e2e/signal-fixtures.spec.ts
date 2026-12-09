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
