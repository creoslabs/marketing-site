// Renders each concept in both themes at desktop size. Run from the repo root: node docs/ui-concepts/overview/shoot.mjs [a b c]
import { chromium } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
const dir = path.dirname(fileURLToPath(import.meta.url));
const which = process.argv.slice(2).length ? process.argv.slice(2) : ["a", "b", "c"];
const browser = await chromium.launch({ channel: "chrome" });
for (const c of which) {
  for (const theme of ["dark", "light"]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await page.goto(`file://${dir}/${c}.html?theme=${theme}`);
    await page.waitForTimeout(250);
    // Size the viewport to the page so the sticky sidebar fills the whole capture.
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: 1440, height: Math.max(900, h) });
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${dir}/shots/${c}-${theme}.png` });
    console.log(c, theme, "height", h);
    await page.close();
  }
}
await browser.close();
