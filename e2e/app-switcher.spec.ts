import { expect, test } from "@playwright/test";

// The menu that switches between the workspace and the apps (dev fixtures, no session): the workspace home first, then a titled list of the apps
// (Signal, then Outlier), with the app you are in marked.
test.use({ storageState: { cookies: [], origins: [] } });

for (const path of ["/qa/library", "/qa/workspace", "/qa/outlier/feed"]) {
  test(`${path}: workspace home, then Apps (Signal, Outlier), with the current app marked`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "under 900px the sidebar is a drawer; the menu is checked at desktop width");
    await page.goto(path, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Switch app/ }).first().click();
    const menu = page.getByRole("menu", { name: /Switch app/ }).or(page.locator('[role="menu"]').filter({ hasText: "Workspace home" })).first();
    await expect(menu).toBeVisible();

    const items = (await menu.getByRole("menuitem").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
    expect(items[0]).toBe("Workspace home");
    expect(items[1]).toMatch(/^Signal/);
    expect(items[2]).toMatch(/^Outlier/);

    // "Apps" is a title over the list, not an item, and sits between the home entry and the apps.
    const order = await menu.evaluate((el) => {
      const kids = [...el.querySelectorAll('[role="menuitem"], [role="separator"], p')].map((n) => (n.textContent ?? "").trim() || n.getAttribute("role"));
      return kids;
    });
    expect(order.slice(0, 3)).toEqual(["Workspace home", "separator", "Apps"]);
    await expect(menu.getByRole("group", { name: "Apps" })).toBeVisible();
    // Exactly one place is marked as the current one.
    expect(await menu.locator('[aria-current="true"]').count()).toBe(1);
    // Every link is readable: none is dimmed except an app that is not available yet.
    for (const link of await menu.getByRole("menuitem").all()) {
      const text = (await link.innerText()).toLowerCase();
      if (text.includes("coming soon")) continue;
      expect(await link.evaluate((n) => Number(getComputedStyle(n).opacity))).toBe(1);
    }
  });
}
