# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: shell-fixture.spec.ts >> the sidebar lists the destinations the Signal Design File shows
- Location: e2e/shell-fixture.spec.ts:18:1

# Error details

```
Error: /qa/analyze

expect(locator).toBeVisible() failed

Locator:  locator('a[href="/qa/analyze"]').first()
Expected: visible
Received: hidden
Timeout:  5000ms

Call log:
  - /qa/analyze locator('a[href="/qa/analyze"]').first() with timeout 5000ms
  - waiting for locator('a[href="/qa/analyze"]').first()
    14 × locator resolved to <a href="/qa/analyze" data-tip="New analysis" class="app-module__fkT_dW__btn app-module__fkT_dW__btnPrimary app-module__fkT_dW__btnSm app-module__fkT_dW__sbNew app-module__fkT_dW__sbTip">…</a>
       - unexpected value "hidden"

```

```yaml
- complementary "Signal":
  - button "Signal by Creos Labs. Switch app":
    - text: Signal
    - img "Creos Labs"
  - 'button "Workspace: Northline Studio. Organisation: Agency workspace. Open the workspace menu"': Northline Studio Agency workspace
  - navigation "Signal":
    - text: Workspace
    - link "Overview":
      - /url: /signal/dashboard
    - link "New analysis ⌘ N":
      - /url: /qa/analyze
    - link "Creative library":
      - /url: /signal
    - link "Compare":
      - /url: /signal/compare
    - link "Insights":
      - /url: /signal/insights
    - text: Account
    - link "Settings":
      - /url: /signal/team
    - link "Help & resources":
      - /url: mailto:hello@creos-labs.com?subject=Signal%20support
  - link "Pro plan. 42 of 100 analyses used. Subscription and usage":
    - /url: /workspace/billing
    - text: Pro plan 42 / 100
    - progressbar "Analyses used this month"
    - text: 42 analyses used this month Manage plan
  - button "Alex Morgan. Open your menu": Alex Morgan alex@northline.co
- button "Search creatives, clients... ⌘ K"
- button "Notifications"
- link "New analysis":
  - /url: /qa/analyze
- main:
  - navigation "Breadcrumb":
    - link "Analyses":
      - /url: /signal
    - text: Fixture testimonial 16x9
  - text: YouTube In-Stream 16:9 Video Duration · 60s
  - heading "Fixture testimonial 16x9" [level=1]
  - paragraph: Analyzed Dec 6 · Ready for review
  - button "Upload revision"
  - button "Share report"
  - button "Export PDF"
  - tablist "Report sections":
    - tab "Overview" [selected]
    - tab "Creative"
    - tab "Technical"
    - tab "Platform"
  - tabpanel:
    - text: 0:00 / 1:00
    - paragraph: OVERALL READINESS
    - paragraph: Ready for review
    - paragraph: Ready for review. No confirmed technical issues, and 4 assessment findings to address, starting with text legibility.
    - img "Readiness 87 out of 100": 87 / 100
    - text: Performance benchmark Top 18%
    - img "Scores higher than 82% of your other video creatives": YOU
    - paragraph: Higher than 82% of your other video creatives in this workspace
    - text: Best practice 82 9 / 13 checks strong Technical 100 All verified requirements met
    - paragraph: OVERVIEW FINDINGS
    - heading "What to improve before launch" [level=2]
    - paragraph: 4 opportunities found
    - article:
      - text: 1 High impact 0:54
      - heading "Hold the closing offer on screen" [level=3]
      - paragraph: Keep the closing offer and call to action on screen for at least three seconds.
      - button "Add to action list"
    - article:
      - text: 2 Low impact YouTube In-Stream
      - heading "Strengthen the opening" [level=3]
      - paragraph: The opening line is clear but does not state the offer.
      - button "Add to action list"
    - article:
      - text: 3 Low impact YouTube In-Stream
      - heading "Show the product earlier and for longer" [level=3]
      - paragraph: The service is first shown on screen at 0:14.
      - button "Add to action list"
    - article:
      - text: 4 Low impact YouTube In-Stream
      - heading "Tighten the edit" [level=3]
      - paragraph: Cuts are slower than the placement's guidance in the middle section.
      - button "Add to action list"
    - article:
      - text: Passed Full creative
      - heading "Placement safe zones" [level=3]
      - paragraph: Key content stays clear of the placement's interface areas.
      - text: Passed
    - complementary "Platform readiness":
      - paragraph: PLATFORM READINESS
      - text: 0 of 2 ready YouTube In-Stream 1 of 3 requirements met Review YouTube Demand Gen 1 of 3 requirements met Review
    - complementary "Attention timeline":
      - paragraph: ATTENTION TIMELINE
      - text: 60 sec ! Strongest visual moment at 0:24
    - button "Present to client Open a clean, branded report"
- alert
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | import fs from "node:fs";
  3  | 
  4  | // The Signal shell on synthetic workspace data (/qa/shell, development only): overflow, landmarks and a screenshot per viewport.
  5  | test.use({ storageState: { cookies: [], origins: [] } });
  6  | const set = process.env.SHOT_SET ?? "after";
  7  | 
  8  | test("shell renders without overflow and with navigation landmarks", async ({ page }, info) => {
  9  |   await page.goto("/qa/shell", { waitUntil: "networkidle" });
  10 |   const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  11 |   expect(overflow).toBeLessThanOrEqual(0);
  12 |   await expect(page.locator("main").first()).toBeVisible();
  13 |   const dir = `docs/ui-qa/${set}/${info.project.name}`;
  14 |   fs.mkdirSync(dir, { recursive: true });
  15 |   await page.screenshot({ path: `${dir}/shell-fixture.png`, fullPage: false });
  16 | });
  17 | 
  18 | test("the sidebar lists the destinations the Signal Design File shows", async ({ page }, info) => {
  19 |   test.skip(info.project.name !== "desktop", "the sidebar is a drawer on small screens");
  20 |   await page.goto("/qa/shell", { waitUntil: "networkidle" });
  21 |   const nav = page.locator("aside, nav").first();
  22 |   for (const href of ["/signal/dashboard", "/qa/analyze", "/signal", "/signal/compare", "/signal/insights", "/signal/team"]) {
> 23 |     await expect(page.locator(`a[href="${href}"]`).first(), href).toBeVisible();
     |                                                                   ^ Error: /qa/analyze
  24 |   }
  25 |   void nav;
  26 | });
  27 | 
```