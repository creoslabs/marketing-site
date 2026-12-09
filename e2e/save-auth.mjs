// Opens Chrome so you can sign in, then saves the session for the browser tests. The file stays on this machine (git-ignored).
// Usage: npm run test:e2e:auth   (set E2E_BASE_URL to use a deployed preview instead of localhost)
import { chromium } from "@playwright/test";
import fs from "node:fs";

const base = process.env.E2E_BASE_URL ?? "http://localhost:3000";
fs.mkdirSync("e2e/.auth", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const page = await (await browser.newContext()).newPage();
await page.goto(`${base}/login`);
console.log("Sign in in the browser window. This closes itself once you reach Signal.");
await page.waitForURL(/\/(signal|workspace)/, { timeout: 5 * 60_000 });
await page.context().storageState({ path: "e2e/.auth/state.json" });
await browser.close();
console.log("Saved e2e/.auth/state.json");
