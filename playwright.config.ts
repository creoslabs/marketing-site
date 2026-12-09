import { defineConfig, devices } from "@playwright/test";
import fs from "node:fs";

// Browser tests use the Google Chrome already on the machine, so no browser download is needed.
// Tests that need a signed-in session read e2e/.auth/state.json (git-ignored). Create it once with `npm run test:e2e:auth`.
const hasAuth = fs.existsSync("e2e/.auth/state.json");
const base = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/.results",
  reporter: [["list"]],
  fullyParallel: false,
  workers: 1,
  use: { baseURL: base, channel: "chrome", trace: "off", storageState: hasAuth ? "e2e/.auth/state.json" : undefined },
  // Starts the dev server when none is running on the port.
  webServer: process.env.E2E_BASE_URL ? undefined : { command: "npm run dev", url: "http://localhost:3000/login", reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "tablet", use: { viewport: { width: 768, height: 1024 } } },
    { name: "mobile", use: { ...devices["iPhone 13"], channel: "chrome", browserName: "chromium" } },
  ],
});
