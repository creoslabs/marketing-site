// Opens Chrome so you can sign in, then saves the session for the browser tests. The file stays on this machine (git-ignored).
// Starts the dev server first if nothing is listening. Usage: npm run test:e2e:auth
// (set E2E_BASE_URL to use a deployed preview instead of localhost)
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import fs from "node:fs";

const base = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const up = async () => fetch(`${base}/login`).then((r) => r.status < 500, () => false);

let server = null;
if (!process.env.E2E_BASE_URL && !(await up())) {
  console.log("Starting the dev server…");
  server = spawn("npm", ["run", "dev"], { stdio: "ignore", detached: false });
  const t0 = Date.now();
  while (!(await up())) {
    if (Date.now() - t0 > 120_000) throw new Error("The dev server did not start within two minutes.");
    await new Promise((r) => setTimeout(r, 1000));
  }
}

fs.mkdirSync("e2e/.auth", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const page = await (await browser.newContext()).newPage();
await page.goto(`${base}/login`);
console.log("Sign in in the browser window. It closes itself once you reach Signal.");
await page.waitForURL(/\/(signal|workspace)/, { timeout: 5 * 60_000 });
await page.context().storageState({ path: "e2e/.auth/state.json" });
await browser.close();
server?.kill();
console.log("Saved e2e/.auth/state.json");
