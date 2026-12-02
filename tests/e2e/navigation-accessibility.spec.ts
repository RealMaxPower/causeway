import { expect, test, type Locator, type Page } from "@playwright/test";

async function expectFocusInside(dialog: Locator) {
  await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
}

async function expectBackgroundHidden(page: Page) {
  await expect(page.locator("main#main")).toBeVisible();
  await expect.poll(() => page.locator("main#main").evaluate((element) =>
    Boolean(element.closest('[aria-hidden="true"], [inert]')),
  )).toBe(true);
}

test.describe("Accessible navigation", () => {
  test("closed mobile navigation has no hidden focus targets; modal wraps and restores focus", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/nodes/A3");
    const trigger = page.getByRole("button", { name: "Open track map" });
    await expect(trigger).toBeVisible();
    await expect(page.locator("#mobile-track-map")).toHaveCount(0);
    // WebKit's native Tab preference can skip links. The drawer regression is
    // about invisible controls entering that sequence, not global link order.
    await trigger.focus();
    await page.keyboard.press("Tab");
    const focused = page.locator(":focus");
    await expect(focused).toBeVisible();
    expect(await focused.evaluate((element) => Boolean(element.closest(
      '#mobile-track-map, [aria-hidden="true"], [inert], [hidden]',
    )))).toBe(false);
    const bounds = (await focused.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(844);

    await trigger.focus();
    await trigger.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Track map", exact: true });
    const close = dialog.getByRole("button", { name: "Close track map" });
    await expect(close).toBeFocused();
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expectBackgroundHidden(page);
    await close.press("Shift+Tab");
    await expect(dialog.getByRole("link").last()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await page.keyboard.press("2");
    await page.keyboard.press("/");
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog", { name: "Search Causeway" })).toHaveCount(0);
    await expect(page).not.toHaveURL(/[?&]l=2/);
    await close.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("mobile navigation releases its modal state on desktop resize", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/nodes/A3");
    await page.getByRole("button", { name: "Open track map" }).click();
    await expect(page.getByRole("dialog", { name: "Track map", exact: true })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.locator("#mobile-track-map")).toHaveCount(0);
    await expect(page.locator("main#main")).toBeFocused();
    await expect.poll(() => page.locator("main#main").evaluate((element) =>
      Boolean(element.closest('[aria-hidden="true"], [inert]')),
    )).toBe(false);
  });

  for (const width of [320, 390, 1280]) {
    test(`search focus and combobox selection work at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/nodes/A3");
      const trigger = page.getByRole("button", { name: "Open search" });
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: "Search Causeway", exact: true });
      const input = dialog.getByRole("combobox", { name: "Search nodes, tracks, pages" });
      await expect(input).toBeFocused();
      await expect(input).toHaveAttribute("aria-expanded", "false");
      const cardBounds = (await dialog.boundingBox())!;
      for (const control of [input, dialog.getByRole("button", { name: "Close search" })]) {
        const bounds = (await control.boundingBox())!;
        expect(bounds.width).toBeGreaterThan(0);
        expect(bounds.x).toBeGreaterThanOrEqual(cardBounds.x);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(cardBounds.x + cardBounds.width);
      }
      await expectBackgroundHidden(page);
      await input.fill("money");
      const options = dialog.getByRole("option");
      await expect(options.first()).toBeVisible();
      expect(await options.count()).toBeGreaterThan(1);
      await expect(input).toHaveAttribute("aria-expanded", "true");
      await expect(input).toHaveAttribute("aria-activedescendant", (await options.first().getAttribute("id"))!);
      await input.press("ArrowDown");
      await expect(input).toBeFocused();
      await expect(input).toHaveAttribute("aria-activedescendant", (await options.nth(1).getAttribute("id"))!);
      await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
      await input.dispatchEvent("keydown", { key: "k", ctrlKey: true, bubbles: true });
      await expect(dialog).toBeVisible();
      await expect(input).toHaveAttribute("aria-activedescendant", (await options.nth(1).getAttribute("id"))!);
      await input.fill("how banks");
      await expect(options.first()).toHaveAttribute("aria-selected", "true");
      await expect(input).toHaveAttribute("aria-activedescendant", (await options.first().getAttribute("id"))!);
      await dialog.getByRole("button", { name: "A", exact: true }).click();
      await expect(input).toHaveAttribute("aria-activedescendant", (await options.first().getAttribute("id"))!);
      await input.focus();
      await input.press("Shift+Tab");
      await expect(dialog.getByRole("button", { name: "Keyboard shortcuts", exact: true })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(input).toBeFocused();
      await input.fill("zzz-no-such-concept");
      await expect(dialog.getByRole("status")).toContainText("No results");
      await expect(input).not.toHaveAttribute("aria-activedescendant");
      await expect(input).toHaveAttribute("aria-expanded", "false");
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    });
  }

  test("nested shortcut help owns Escape and returns focus to search", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open search" }).click();
    const search = page.getByRole("dialog", { name: "Search Causeway", exact: true });
    const trigger = search.getByRole("button", { name: "Keyboard shortcuts", exact: true });
    await trigger.click();
    const help = page.getByRole("dialog", { name: "Keyboard shortcuts", exact: true });
    await expect(help).toBeVisible();
    await expectFocusInside(help);
    await help.getByRole("button", { name: "Close", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(help.getByRole("checkbox", { name: /Enable single-key shortcuts/ })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(help).toHaveCount(0);
    await expect(search).toBeVisible();
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(search).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Open search" })).toBeFocused();
  });

  test("reader settings opens explicitly and closes with focus return without trapping", async ({ page }) => {
    await page.goto("/nodes/A3");
    const trigger = page.getByRole("button", { name: "Reader settings and layer guide", exact: true });
    const settings = page.getByRole("dialog", { name: "Reader settings and layer guide", exact: true });
    await expect(trigger).toBeVisible();
    await expect(settings).toHaveCount(0);
    await trigger.focus();
    await trigger.press("Enter");
    await expect(settings).toBeVisible();
    await expect(settings).not.toHaveAttribute("aria-modal", "true");
    await expectFocusInside(settings);
    await page.keyboard.press("Escape");
    await expect(settings).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.press("Enter");
    await settings.getByRole("button", { name: "Close", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect.poll(() => settings.evaluateAll((elements) =>
      elements.some((element) => element.contains(document.activeElement)),
    )).toBe(false);
  });

  test("depth is a pressed-button group and shortcuts respect editable and modified keys", async ({ page }) => {
    await page.goto("/nodes/A3?l=1");
    const depths = page.getByRole("group", { name: "Choose depth" });
    await expect(depths.getByRole("button", { name: /L1 · Pocket/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("tablist")).toHaveCount(0);
    await depths.getByRole("button", { name: /L2 · Working model/ }).click();
    await expect(page).toHaveURL(/\?l=2/);
    await expect(depths.getByRole("button", { name: /L2 · Working model/ })).toHaveAttribute("aria-pressed", "true");
    await page.evaluate(() => {
      const field = document.createElement("div");
      field.contentEditable = "true";
      field.setAttribute("aria-label", "Synthetic editable fixture");
      document.querySelector("main")!.append(field);
      field.focus();
    });
    await page.keyboard.type("1/?");
    await expect(page.locator('[contenteditable="true"]')).toHaveText("1/?");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(/\?l=2/);
    await depths.getByRole("button", { name: /L2 · Working model/ }).focus();
    await page.keyboard.press("Alt+1");
    await expect(page).toHaveURL(/\?l=2/);
    await page.keyboard.press("3");
    await expect(page).toHaveURL(/\?l=3/);
  });

  test("single-key shortcuts can be disabled persistently while buttons and command search work", async ({ page }) => {
    await page.goto("/nodes/A3?l=1");
    await page.getByRole("button", { name: "Open search" }).click();
    await page.getByRole("button", { name: "Keyboard shortcuts", exact: true }).click();
    await page.getByRole("checkbox", { name: /Enable single-key shortcuts/ }).uncheck();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.reload();
    const depth = page.getByRole("button", { name: /L1 · Pocket/ });
    await depth.focus();
    for (const key of ["2", "/", "?"]) await page.keyboard.press(key);
    await expect(page).toHaveURL(/\?l=1/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("Control+k");
    const search = page.getByRole("dialog", { name: "Search Causeway", exact: true });
    await expect(search).toBeVisible();
    // The mouse remains where the previous help setting was clicked. Rendering
    // rows below that stationary pointer must not select one by hover entry.
    await search.getByRole("combobox").fill("money");
    await expect(search.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowDown");
    await expect(search.getByRole("option").nth(1)).toHaveAttribute("aria-selected", "true");
    await search.getByRole("button", { name: "Keyboard shortcuts", exact: true }).click();
    await expect(page.getByRole("checkbox", { name: /Enable single-key shortcuts/ })).not.toBeChecked();
  });
});
