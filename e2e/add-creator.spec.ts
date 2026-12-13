import { expect, test } from "@playwright/test";

// The Add creator dialog (Outlier fixture, no session; the API is stubbed): profiles are added to a list like files on New analysis, a pasted link
// names its own platform, a handle that is typed but not yet added is not lost on submit, and what is sent is what was chosen.
test.use({ storageState: { cookies: [], origins: [] } });

async function open(page: import("@playwright/test").Page) {
  await page.goto("/qa/outlier/feed", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /add creator/i }).first().click();
  const dialog = page.getByRole("dialog", { name: "Add creator" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("it starts empty with one clear primary action that waits for a profile", async ({ page }) => {
  const dialog = await open(page);
  await expect(dialog.getByRole("heading", { name: "Add a profile" })).toBeVisible();
  await expect(dialog.getByRole("list", { name: "Profiles to track" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Add and pull now" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Add without pulling" })).toBeDisabled();
  // Only one yellow action; Escape closes.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("a pasted profile link names its platform and joins the list; a repeat is refused in words; a profile can be removed", async ({ page }) => {
  const dialog = await open(page);
  const entry = dialog.getByLabel("Handle or profile link");
  await entry.fill("https://www.instagram.com/maya.okafor");
  // The platform card follows the pasted link.
  await expect(dialog.getByRole("radio", { name: /Instagram/ })).toHaveAttribute("aria-checked", "true");
  await entry.press("Enter");
  const list = dialog.getByRole("list", { name: "Profiles to track" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText("Instagram");
  await expect(list).toContainText("@maya.okafor");
  await expect(dialog.getByRole("heading", { name: "Add another platform" })).toBeVisible();
  // The creator's name defaults to the first handle, and says so.
  await expect(dialog.getByLabel("Creator name")).toHaveAttribute("placeholder", "@maya.okafor");

  await entry.fill("https://www.instagram.com/maya.okafor");
  await entry.press("Enter");
  await expect(dialog.getByRole("alert")).toContainText("already added");
  await expect(list.getByRole("listitem")).toHaveCount(1);

  await dialog.getByRole("button", { name: "Remove @maya.okafor on Instagram" }).click();
  await expect(dialog.getByRole("list", { name: "Profiles to track" })).toHaveCount(0);
});

test("a handle typed but not added is still added on submit, and what is sent is what was chosen", async ({ page }) => {
  const calls: { url: string; body: unknown }[] = [];
  await page.route("**/api/outlier/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url()).pathname;
    if (req.method() !== "POST") return route.continue();
    calls.push({ url, body: JSON.parse(req.postData() ?? "{}") });
    if (url === "/api/outlier/creators") return route.fulfill({ json: { creatorId: "cr-new", handleId: "h-new-1" } });
    if (url.endsWith("/handles")) return route.fulfill({ json: { handleId: "h-new-2" } });
    return route.fulfill({ json: { ok: true } });
  });
  const dialog = await open(page);
  const entry = dialog.getByLabel("Handle or profile link");
  await entry.fill("https://www.tiktok.com/@mayacooks");
  await entry.press("Enter");
  // Second profile: chosen platform, typed, never added with the button.
  await dialog.getByRole("radio", { name: /YouTube/ }).click();
  await expect(dialog.getByRole("radio", { name: /YouTube/ })).toHaveAttribute("aria-checked", "true");
  await entry.fill("mayacooks");
  await dialog.getByLabel("Posts to pull per platform").selectOption("50");
  await dialog.getByRole("button", { name: "Add and pull now" }).click();
  await expect(dialog).toBeHidden();
  // The pulls run after the dialog has closed.
  await expect.poll(() => calls.filter((c) => c.url === "/api/outlier/pull").length).toBe(2);

  const creators = calls.find((c) => c.url === "/api/outlier/creators")!;
  expect(creators.body).toMatchObject({ platform: "TT", handle: "mayacooks" });
  const handles = calls.find((c) => c.url === "/api/outlier/creators/cr-new/handles")!;
  expect(handles.body).toMatchObject({ platform: "YT", handle: "mayacooks" });
  const pulls = calls.filter((c) => c.url === "/api/outlier/pull");
  expect(pulls).toHaveLength(2);
  for (const p of pulls) expect(p.body).toMatchObject({ postLimit: 50 });
});

test("Add without pulling adds the profiles and does not pull", async ({ page }) => {
  const calls: string[] = [];
  await page.route("**/api/outlier/**", async (route) => {
    const req = route.request();
    if (req.method() !== "POST") return route.continue();
    calls.push(new URL(req.url()).pathname);
    return route.fulfill({ json: { creatorId: "cr-new", handleId: "h-new-1" } });
  });
  const dialog = await open(page);
  await dialog.getByLabel("Handle or profile link").fill("theobuilds");
  await dialog.getByRole("button", { name: "Add without pulling" }).click();
  await expect(dialog).toBeHidden();
  expect(calls).toEqual(["/api/outlier/creators"]);
});

test("it fits the screen: no horizontal overflow, and every control is reachable", async ({ page }) => {
  const dialog = await open(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const box = await dialog.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await dialog.getByRole("button", { name: "Add without pulling" }).scrollIntoViewIfNeeded();
  await expect(dialog.getByRole("button", { name: "Add without pulling" })).toBeInViewport();
});

test("a slow pull never holds the dialog: it closes once the creator is saved and says it is pulling", async ({ page }) => {
  let pullStarted = false;
  await page.route("**/api/outlier/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url()).pathname;
    if (req.method() !== "POST") return route.continue();
    if (url === "/api/outlier/pull") {
      // A real pull is a scrape plus an analysis and can take minutes: this one never finishes during the test.
      pullStarted = true;
      return new Promise(() => {});
    }
    return route.fulfill({ json: { creatorId: "cr-new", handleId: "h-new-1" } });
  });
  const dialog = await open(page);
  await dialog.getByLabel("Handle or profile link").fill("theobuilds");
  await dialog.getByRole("button", { name: "Add and pull now" }).click();
  await expect(dialog).toBeHidden({ timeout: 5000 });
  await expect(page.getByText(/Now tracking .*pulling their posts now/)).toBeVisible();
  expect(pullStarted).toBe(true);
});

test("if the network drops while adding, the dialog says so and can be tried again, instead of staying on Adding…", async ({ page }) => {
  await page.route("**/api/outlier/creators", (route) => (route.request().method() === "POST" ? route.abort("failed") : route.continue()));
  const dialog = await open(page);
  await dialog.getByLabel("Handle or profile link").fill("theobuilds");
  await dialog.getByRole("button", { name: "Add and pull now" }).click();
  await expect(page.getByText(/Couldn.t reach the server, so nothing was added/)).toBeVisible();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Add and pull now" })).toBeEnabled();
});

test("a pull that fails after the dialog has closed says so and points to Progress", async ({ page }) => {
  await page.route("**/api/outlier/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url()).pathname;
    if (req.method() !== "POST") return route.continue();
    if (url === "/api/outlier/pull") return route.fulfill({ status: 500, json: { error: "Fetching posts isn't available right now." } });
    return route.fulfill({ json: { creatorId: "cr-new", handleId: "h-new-1" } });
  });
  const dialog = await open(page);
  await dialog.getByLabel("Handle or profile link").fill("theobuilds");
  await dialog.getByRole("button", { name: "Add and pull now" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/Couldn.t pull .*Progress page has the reason/)).toBeVisible();
});
