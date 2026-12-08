import { expect, test, type Locator, type Page } from "@playwright/test";

const scenarioName = "Synthetic keyboard scenario";
const pinsKey = "causeway.regime.scenarios.v1";
const drawer = (page: Page) => page.getByRole("dialog", { name: "Pinned scenarios", exact: true });
const pinTrigger = (page: Page) => page.getByRole("button", { name: /^Pin scenarios/ });

async function expectFocusInside(page: Page, popup: Locator) {
  for (const key of ["Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    await expect.poll(() => popup.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }
}

async function openDrawer(page: Page) {
  await page.goto("/lab");
  const trigger = pinTrigger(page);
  await expect(trigger).toBeEnabled();
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(drawer(page)).toBeVisible();
  await expect(drawer(page)).toHaveAttribute("aria-modal", "true");
  await expect(drawer(page).getByRole("button", { name: "Close", exact: true })).toBeFocused();
}

async function addPin(page: Page) {
  await drawer(page).getByRole("textbox", { name: "Pin current regime as", exact: true }).fill(scenarioName);
  await drawer(page).getByRole("button", { name: "Pin", exact: true }).click();
  await expect(drawer(page).getByRole("button", { name: scenarioName, exact: true })).toBeVisible();
}

async function importPins(page: Page) {
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), pinsKey);
  const file = Buffer.from(JSON.stringify({ version: 1, scenarios: saved }));
  const choosing = page.waitForEvent("filechooser");
  await drawer(page).getByRole("button", { name: "Import…", exact: true }).click();
  await (await choosing).setFiles({ name: "synthetic-keyboard-scenarios.json", mimeType: "application/json", buffer: file });
}

test("nested Lab dialogs fit a 320px viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }); });
  await openDrawer(page);
  await addPin(page);
  await importPins(page);
  const confirmation = page.getByRole("dialog", { name: "Confirm scenario import", exact: true });
  await expect(confirmation).toBeVisible();
  async function expectWithinViewport(popup: Locator) {
    const bounds = await popup.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(321);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(641);
  }
  await expectWithinViewport(confirmation);
  await page.keyboard.press("Escape");
  await drawer(page).getByRole("button", { name: "Share", exact: true }).click();
  const copy = page.getByRole("dialog", { name: "Copy share URL", exact: true });
  await expect(copy).toBeVisible();
  await expectWithinViewport(copy);
  await expect(copy.getByRole("textbox", { name: "Share URL", exact: true })).toBeFocused();
});

for (const width of [1280, 390]) {
  test.describe(`Modal keyboard behavior at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test("Playbook reset focuses Cancel, contains focus and restores Reset", async ({ page }) => {
      await page.goto("/playbook");
      const notes = page.getByRole("textbox", { name: "Your notes", exact: true, includeHidden: true });
      await notes.fill("Synthetic retained keyboard draft.");
      const reset = page.getByRole("button", { name: "Reset", exact: true });
      await reset.focus();
      await page.keyboard.press("Enter");
      const popup = page.getByRole("dialog", { name: "Clear all answers?", exact: true });
      await expect(popup).toHaveAttribute("aria-modal", "true");
      await expect(popup).toHaveAccessibleDescription(/eight axes and notes will be reset/);
      await expect(popup.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
      await expectFocusInside(page, popup);
      await expect.poll(() => notes.evaluate((element) => !!element.closest('[inert], [aria-hidden="true"]'))).toBe(true);
      await page.keyboard.press("Escape");
      await expect(popup).toHaveCount(0);
      await expect(reset).toBeFocused();
      await expect(notes).toHaveValue("Synthetic retained keyboard draft.");
      await page.keyboard.press("Enter");
      await popup.getByRole("button", { name: "Clear playbook", exact: true }).click();
      await expect(reset).toBeFocused();
      await expect(notes).toHaveValue("");
    });

    test("scenario drawer contains focus and restores its trigger", async ({ page }) => {
      await openDrawer(page);
      await expectFocusInside(page, drawer(page));
      const close = drawer(page).getByRole("button", { name: "Close", exact: true });
      const last = drawer(page).getByRole("button", { name: "Import…", exact: true });
      await last.focus();
      await page.keyboard.press("Tab");
      await expect(close).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(last).toBeFocused();
      const background = page.getByRole("button", { name: "Share current", exact: true, includeHidden: true });
      await expect.poll(() => background.evaluate((element) => !!element.closest('[inert], [aria-hidden="true"]'))).toBe(true);
      await page.keyboard.press("Escape");
      await expect(drawer(page)).toHaveCount(0);
      await expect(pinTrigger(page)).toBeFocused();
    });

    test("rename Escape cancels the edit without closing the drawer", async ({ page }) => {
      await openDrawer(page);
      await addPin(page);
      const rename = drawer(page).getByRole("button", { name: scenarioName, exact: true });
      await rename.click();
      const input = drawer(page).getByRole("textbox", { name: `Rename ${scenarioName}`, exact: true });
      await expect(input).toBeFocused();
      await input.fill("Synthetic discarded rename");
      await page.keyboard.press("Escape");
      await expect(drawer(page)).toBeVisible();
      await expect(rename).toBeFocused();
      await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!)[0].name, pinsKey)).toBe(scenarioName);
      await page.keyboard.press("Escape");
      await expect(drawer(page)).toHaveCount(0);
      await expect(pinTrigger(page)).toBeFocused();
    });

    test("nested import Escape closes only confirmation and restores Import", async ({ page }) => {
      await openDrawer(page);
      await addPin(page);
      await importPins(page);
      const confirmation = page.getByRole("dialog", { name: "Confirm scenario import", exact: true });
      await expect(confirmation).toHaveAttribute("aria-modal", "true");
      await expect(confirmation).toHaveAccessibleDescription(/replace.*current.*pinned/);
      await expect(confirmation.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
      await expectFocusInside(page, confirmation);
      await page.keyboard.press("Escape");
      await expect(confirmation).toHaveCount(0);
      await expect(drawer(page)).toBeVisible();
      await expect(drawer(page).getByRole("button", { name: "Import…", exact: true })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(drawer(page)).toHaveCount(0);
      await expect(pinTrigger(page)).toBeFocused();
    });

    test("nested copy dialog labels and selects the URL, then restores Share", async ({ page }) => {
      await page.addInitScript(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }); });
      await openDrawer(page);
      await addPin(page);
      const share = drawer(page).getByRole("button", { name: "Share", exact: true });
      await share.click();
      const copy = page.getByRole("dialog", { name: "Copy share URL", exact: true });
      const url = copy.getByRole("textbox", { name: "Share URL", exact: true });
      await expect(copy).toHaveAttribute("aria-modal", "true");
      await expect(copy).toHaveAccessibleDescription(/Select the URL/);
      await expect(url).toBeFocused();
      expect(await url.evaluate((element: HTMLTextAreaElement) => element.selectionEnd - element.selectionStart)).toBe((await url.inputValue()).length);
      await expectFocusInside(page, copy);
      await page.keyboard.press("Escape");
      await expect(copy).toHaveCount(0);
      await expect(drawer(page)).toBeVisible();
      await expect(share).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(pinTrigger(page)).toBeFocused();
    });

    test("standalone copy dialog restores Share current", async ({ page }) => {
      await page.addInitScript(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }); });
      await page.goto("/lab");
      const share = page.getByRole("button", { name: "Share current", exact: true });
      await expect(share).toBeEnabled();
      await share.focus();
      await page.keyboard.press("Enter");
      const copy = page.getByRole("dialog", { name: "Copy share URL", exact: true });
      await expect(copy.getByRole("textbox", { name: "Share URL", exact: true })).toBeFocused();
      await expectFocusInside(page, copy);
      await copy.getByRole("button", { name: "Close", exact: true }).click();
      await expect(copy).toHaveCount(0);
      await expect(share).toBeFocused();
    });

    test("reduced-motion drawer stays within the viewport", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openDrawer(page);
      const geometry = await drawer(page).evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        return { left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom, width: innerWidth, height: innerHeight, duration: getComputedStyle(element).animationDuration };
      });
      expect(geometry.left).toBeGreaterThanOrEqual(-1);
      expect(geometry.right).toBeLessThanOrEqual(geometry.width + 1);
      expect(geometry.top).toBeGreaterThanOrEqual(-1);
      expect(geometry.bottom).toBeLessThanOrEqual(geometry.height + 1);
      expect(parseFloat(geometry.duration)).toBeLessThan(0.001);
      await page.keyboard.press("Escape");
      await expect(pinTrigger(page)).toBeFocused();
    });
  });
}
