// Regenerates the product pictures on the public site (public/marketing/*.webp) from the product's own synthetic example data.
//
//   1. npm run dev            (port 3000, or set SHOTS_BASE)
//   2. node scripts/marketing-shots.mjs
//
// The pictures come from /examples/signal (the public example report) and /qa/library?example=1 (the library, creatives named "Example ...").
// Never point this at real customer data: the public site shows made-up creative only, and says so in a caption. The library picture is
// cropped to the main column, so the app's sidebar (the example account and plan names) never appears.
import { chromium } from "@playwright/test";
import sharp from "sharp";
import path from "node:path";

const base = process.env.SHOTS_BASE ?? "http://localhost:3000";
const out = path.resolve(import.meta.dirname, "../public/marketing");
const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2, colorScheme: "dark" });
await ctx.addCookies([{ name: "signal-theme", value: "dark", url: base }]);
const page = await ctx.newPage();

async function save(buffer, name, width) {
  const webp = await sharp(buffer).resize({ width }).webp({ quality: 82 }).toBuffer();
  await sharp(webp).toFile(path.join(out, `${name}.webp`));
  const m = await sharp(webp).metadata();
  console.log(name, `${m.width}x${m.height}`, `${Math.round(webp.length / 1024)} KB`);
}

await page.goto(`${base}/examples/signal`, { waitUntil: "networkidle" });
await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
const hero = page.locator("div[class*=hero]").first();
const box = await hero.boundingBox();
const card = await hero.locator("> *").nth(1).boundingBox();
await save(await page.screenshot({ clip: { x: box.x - 24, y: box.y - 24, width: box.width + 48, height: box.height + 48 } }), "signal-report-score", 1400);
await save(await page.screenshot({ clip: card }), "signal-score-card", 1000);

await page.goto(`${base}/qa/library?example=1`, { waitUntil: "networkidle" });
await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
await save(await page.screenshot({ clip: { x: 248, y: 0, width: 1192, height: 900 } }), "signal-library", 1600);

await browser.close();
