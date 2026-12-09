import { test } from "@playwright/test";
import fs from "node:fs";

// Captures the screens listed below into docs/ui-qa/<set>/<viewport>/<name>.png.
//   SHOT_SET=before npm run qa:shots   (default "after")
// Needs a saved session (npm run test:e2e:auth). Report screens use the first report in the library of the active workspace;
// that is data on this machine, so check the images for customer information before committing them.
const set = process.env.SHOT_SET ?? "after";

const STATIC: [string, string][] = [
  ["workspaces", "/signal/overview"],
  ["workspace-overview", "/signal/dashboard"],
  ["library", "/signal"],
  ["new-analysis", "/signal/analyze"],
  ["compare", "/signal/compare"],
  ["insights", "/signal/insights"],
  ["opportunities", "/signal/opportunities"],
  ["brand-profile", "/signal/brand"],
  ["team", "/signal/team"],
  ["integrations", "/signal/integrations"],
  ["billing", "/workspace/billing"],
  ["account", "/workspace/account"],
  ["workspace-team", "/workspace/team"],
  ["workspace-integrations", "/workspace/integrations"],
  ["products", "/workspace/products"],
];

const REPORT: [string, string][] = [
  ["report-overview", ""],
  ["report-recommendations", "?tab=recommendations"],
  ["report-strategy", "?tab=analysis&mode=strategy"],
  ["report-checks", "?tab=analysis&mode=checks"],
  ["report-evidence", "?tab=analysis&mode=evidence"],
  ["report-revisions", "?panel=revisions"],
];

test.skip(!fs.existsSync("e2e/.auth/state.json"), "needs a saved session: npm run test:e2e:auth");

test("capture screens", async ({ page }, info) => {
  test.setTimeout(10 * 60_000);
  const dir = `docs/ui-qa/${set}/${info.project.name}`;
  fs.mkdirSync(dir, { recursive: true });
  const shot = async (name: string, url: string) => {
    await page.goto(url, { waitUntil: "networkidle" });
    await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
  };
  for (const [name, url] of STATIC) await shot(name, url);
  await page.goto("/signal", { waitUntil: "networkidle" });
  const href = await page.locator('a[href^="/signal/report/"]').first().getAttribute("href");
  if (href) for (const [name, q] of REPORT) await shot(name, href.split("?")[0] + q);
});
