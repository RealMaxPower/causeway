import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const regimeKey = "causeway.regime.v1";
const scenariosKey = "causeway.regime.scenarios.v1";
const shared = { inflation: 6, fedFunds: 6.5, unemployment: 7, sloos: 35 };
const encoded = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const funds = (page: Page) => page.getByRole("slider", { name: "Money · Fed funds", exact: true });
const preview = (page: Page) => page.getByText("Shared scenario preview", { exact: true });
const pinned = (page: Page) => page.getByRole("dialog", { name: "Pinned scenarios", exact: true });
const stored = (page: Page, key: string) => page.evaluate((name) => localStorage.getItem(name), key);

async function saveLocalRegime(page: Page) {
  await page.goto("/lab");
  await expect(funds(page)).toBeEnabled();
  await funds(page).press("Home");
  await expect(funds(page)).toHaveValue("0");
  await expect.poll(async () => JSON.parse((await stored(page, regimeKey)) ?? "null")?.fedFunds).toBe(0);
}

async function pin(page: Page, name: string) {
  await page.getByRole("button", { name: /^Pin scenarios/ }).click();
  await pinned(page).getByRole("textbox", { name: "Pin current regime as", exact: true }).fill(name);
  await pinned(page).getByRole("button", { name: "Pin", exact: true }).click();
  await expect(pinned(page).getByRole("button", { name, exact: true })).toBeVisible();
  await expect.poll(async () => JSON.parse((await stored(page, scenariosKey)) ?? "null")?.length).toBe(1);
}

async function upload(page: Page, buffer: Buffer) {
  const choosing = page.waitForEvent("filechooser");
  await pinned(page).getByRole("button", { name: "Import…", exact: true }).click();
  await (await choosing).setFiles({ name: "synthetic-scenarios.json", mimeType: "application/json", buffer });
}

test.describe("Saved and shared Lab scenarios", () => {
  test("preview edits stay separate until adoption, and Keep restores the saved regime", async ({ page }) => {
    await saveLocalRegime(page);
    const before = await stored(page, regimeKey);
    const url = `/lab?regime=${encoded(shared)}&name=Synthetic&view=fixture#results`;
    await page.goto(url);
    await expect(preview(page)).toBeVisible();
    await expect(funds(page)).toHaveValue("6.5");
    await funds(page).press("ArrowRight");
    await expect(funds(page)).toHaveValue("6.6");
    expect(await stored(page, regimeKey)).toBe(before);
    await page.getByRole("button", { name: "Keep my Lab", exact: true }).click();
    await expect(page).toHaveURL(/\/lab\?view=fixture#results$/);
    await expect(funds(page)).toHaveValue("0");
    await page.reload();
    await expect(funds(page)).toHaveValue("0");

    await page.goto(url);
    await expect(preview(page)).toBeVisible();
    await funds(page).press("ArrowRight");
    await page.getByRole("button", { name: "Use shared scenario", exact: true }).click();
    await expect(preview(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/lab\?view=fixture#results$/);
    await expect.poll(async () => JSON.parse((await stored(page, regimeKey))!).fedFunds).toBe(6.6);
    await page.reload();
    await expect(funds(page)).toHaveValue("6.6");
  });

  test("back and forward change shared previews without writing saved inputs", async ({ page }) => {
    await saveLocalRegime(page);
    const before = await stored(page, regimeKey);
    await page.goto(`/lab?regime=${encoded(shared)}`);
    await expect(preview(page)).toBeVisible();
    await expect(funds(page)).toHaveValue("6.5");
    await page.goto(`/lab?regime=${encoded({ ...shared, fedFunds: 4.5 })}`);
    await expect(funds(page)).toHaveValue("4.5");
    await page.goBack();
    await expect(funds(page)).toHaveValue("6.5");
    await page.goBack();
    await expect(preview(page)).toHaveCount(0);
    await expect(funds(page)).toHaveValue("0");
    await page.goForward();
    await expect(preview(page)).toBeVisible();
    await expect(funds(page)).toHaveValue("6.5");
    expect(await stored(page, regimeKey)).toBe(before);
  });

  test("fragment shares follow history and keep unrelated URL state on adoption", async ({ page }) => {
    await saveLocalRegime(page);
    const before = await stored(page, regimeKey);
    await page.goto(`/lab?view=fixture#regime=${encoded(shared)}&name=Synthetic&section=results`);
    await expect(preview(page)).toBeVisible();
    await expect(funds(page)).toHaveValue("6.5");
    await page.goto(`/lab?view=fixture#regime=${encoded({ ...shared, fedFunds: 4.5 })}&section=results`);
    await expect(funds(page)).toHaveValue("4.5");
    await page.goBack();
    await expect(funds(page)).toHaveValue("6.5");
    await page.goForward();
    await expect(funds(page)).toHaveValue("4.5");
    expect(await stored(page, regimeKey)).toBe(before);
    await page.getByRole("button", { name: "Use shared scenario", exact: true }).click();
    await expect(page).toHaveURL(/\/lab\?view=fixture#section=results$/);
    await page.reload();
    await expect(funds(page)).toHaveValue("4.5");
  });

  for (const [kind, query] of [
    ["malformed", "regime=invalid-payload"],
    ["missing axes", `regime=${encoded({ inflation: 6 })}`],
    ["non-numeric axis", `regime=${encoded({ ...shared, fedFunds: "6.5" })}`],
    ["duplicate parameter", `regime=${encoded(shared)}&regime=${encoded(shared)}`],
    ["query and fragment conflict", `regime=${encoded(shared)}#regime=${encoded(shared)}`],
  ]) {
    test(`invalid shared ${kind} does not reset the saved Lab`, async ({ page }) => {
      await saveLocalRegime(page);
      const before = await stored(page, regimeKey);
      await page.goto(`/lab?${query}`);
      await expect(page.getByText("This shared scenario is invalid. Your saved Lab has not changed.", { exact: true })).toBeVisible();
      await expect(funds(page)).toHaveValue("0");
      expect(await stored(page, regimeKey)).toBe(before);
      await expect(preview(page)).toHaveCount(0);
    });
  }

  test("pin/export/import round trip replaces pins only after explicit confirmation", async ({ browser, baseURL }) => {
    const sender = await browser.newContext({ baseURL });
    const recipient = await browser.newContext({ baseURL });
    try {
      const sendingPage = await sender.newPage();
      await saveLocalRegime(sendingPage);
      await pin(sendingPage, "Synthetic exported scenario");
      const downloadStarted = sendingPage.waitForEvent("download");
      await pinned(sendingPage).getByRole("button", { name: "Export (1)", exact: true }).click();
      const download = await downloadStarted;
      const file = await readFile((await download.path())!);
      const exported = JSON.parse(file.toString("utf8"));
      expect(exported.version).toBe(1);
      expect(exported.scenarios).toHaveLength(1);
      expect(exported.scenarios[0].inputs.fedFunds).toBe(0);

      const receivingPage = await recipient.newPage();
      await receivingPage.goto("/lab");
      await expect(funds(receivingPage)).toBeEnabled();
      await funds(receivingPage).press("End");
      await pin(receivingPage, "Synthetic existing scenario");
      const before = await stored(receivingPage, scenariosKey);
      await upload(receivingPage, file);
      const confirmation = receivingPage.getByRole("dialog", { name: "Confirm scenario import", exact: true });
      await expect(confirmation).toBeVisible();
      expect(await stored(receivingPage, scenariosKey)).toBe(before);
      await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
      expect(await stored(receivingPage, scenariosKey)).toBe(before);

      await upload(receivingPage, file);
      await confirmation.getByRole("button", { name: "Replace & import", exact: true }).click();
      await expect(pinned(receivingPage).getByRole("button", { name: "Synthetic exported scenario", exact: true })).toBeVisible();
      await expect(pinned(receivingPage).getByRole("button", { name: "Synthetic existing scenario", exact: true })).toHaveCount(0);
      await pinned(receivingPage).getByRole("button", { name: "Apply", exact: true }).click();
      await pinned(receivingPage).getByRole("button", { name: "Close", exact: true }).click();
      await expect(funds(receivingPage)).toHaveValue("0");
      await receivingPage.reload();
      await expect(funds(receivingPage)).toHaveValue("0");
      await receivingPage.getByRole("button", { name: "Pin scenarios (1)", exact: true }).click();
      await expect(pinned(receivingPage).getByRole("button", { name: "Synthetic exported scenario", exact: true })).toBeVisible();
    } finally {
      await sender.close();
      await recipient.close();
    }
  });

  test("unknown versions, corrupt entries and duplicate IDs cannot partially replace pins", async ({ page }) => {
    await saveLocalRegime(page);
    await pin(page, "Synthetic retained scenario");
    const before = await stored(page, scenariosKey);
    const saved = JSON.parse(before!);
    const invalid = [
      { version: 99, scenarios: saved },
      { version: 1, scenarios: [...saved, { ...saved[0], id: "synthetic-invalid", inputs: { ...shared, fedFunds: "invalid" } }] },
      { version: 1, scenarios: [saved[0], saved[0]] },
    ];
    for (const value of invalid) {
      await upload(page, Buffer.from(JSON.stringify(value)));
      await expect(page.getByText("Couldn't read any scenarios from that file.", { exact: true })).toBeVisible();
      await expect(page.getByRole("dialog", { name: "Confirm scenario import", exact: true })).toHaveCount(0);
      expect(await stored(page, scenariosKey)).toBe(before);
      await expect(pinned(page).getByRole("button", { name: "Synthetic retained scenario", exact: true })).toBeVisible();
    }
  });

  test("storage denial leaves a usable session with an explicit warning and share fallback", async ({ page }) => {
    await page.addInitScript(() => {
      for (const method of ["getItem", "setItem", "removeItem"]) {
        Object.defineProperty(Storage.prototype, method, { configurable: true, value: () => { throw new Error("Synthetic storage denial"); } });
      }
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    });
    const chunks = Promise.withResolvers<void>();
    await page.route("**/_next/static/**/*.js", async (route) => {
      await chunks.promise;
      await route.continue();
    });
    const rate = funds(page);
    const share = page.getByRole("button", { name: "Share current", exact: true });
    const pinScenarios = page.getByRole("button", { name: /^Pin scenarios/ });
    const picker = page.getByRole("region", { name: "Scenario picker", exact: true });
    const composer = page.getByRole("region", { name: "Regime composer", exact: true });
    const policyRate = page.getByRole("slider", { name: "Hypothetical policy-rate change", exact: true });
    const controls = [
      rate, share, pinScenarios, policyRate,
      picker.getByRole("button", { pressed: true }),
      composer.getByRole("button", { pressed: true }),
    ];
    try {
      await page.goto("/lab", { waitUntil: "commit" });
      for (const control of controls) await expect(control).toBeDisabled();
    } finally {
      chunks.resolve();
    }
    await expect(page.getByText("Browser storage is unavailable. Unsaved Lab changes last only this session; share or export to keep a copy.", { exact: true })).toBeVisible();
    for (const control of controls) await expect(control).toBeEnabled();
    await rate.press("Home");
    await expect(rate).toHaveValue("0");
    await share.click();
    const fallback = page.getByRole("dialog", { name: "Copy share URL", exact: true });
    await expect(fallback).toBeVisible();
    const url = new URL(await fallback.getByRole("textbox").inputValue());
    expect(url.searchParams.has("regime")).toBe(false);
    const payload = new URLSearchParams(url.hash.slice(1)).get("regime");
    expect(JSON.parse(Buffer.from(payload!, "base64url").toString()).fedFunds).toBe(0);
  });

  test("failed adoption keeps the shared preview and previously saved inputs", async ({ page }) => {
    await saveLocalRegime(page);
    const before = await stored(page, regimeKey);
    // A fragment-only navigation keeps the same document, so install the
    // failure in this document rather than waiting for a new-page init script.
    await page.evaluate(() => {
      Object.defineProperty(Storage.prototype, "setItem", { configurable: true, value: () => { throw new Error("Synthetic storage denial"); } });
    });
    await page.goto(`/lab#regime=${encoded(shared)}`);
    await expect(preview(page)).toBeVisible();
    await funds(page).press("ArrowRight");
    await page.getByRole("button", { name: "Use shared scenario", exact: true }).click();
    await expect(preview(page)).toBeVisible();
    await expect(funds(page)).toHaveValue("6.6");
    await expect(page).toHaveURL(/#regime=/);
    await expect(page.getByText(/Unsaved Lab changes last only this session/)).toBeVisible();
    expect(await stored(page, regimeKey)).toBe(before);
  });

  test("failed confirmed file import retains existing pins and the import preview", async ({ page }) => {
    await saveLocalRegime(page);
    await pin(page, "Synthetic retained scenario");
    const before = await stored(page, scenariosKey);
    const saved = JSON.parse(before!);
    await page.evaluate(() => {
      Object.defineProperty(Storage.prototype, "setItem", { configurable: true, value: () => { throw new Error("Synthetic storage denial"); } });
    });
    await upload(page, Buffer.from(JSON.stringify({ version: 1, scenarios: [{ ...saved[0], id: "synthetic-replacement", name: "Synthetic replacement scenario" }] })));
    const confirmation = page.getByRole("dialog", { name: "Confirm scenario import", exact: true });
    await confirmation.getByRole("button", { name: "Replace & import", exact: true }).click();
    await expect(confirmation.getByRole("alert")).toHaveText(/save the imported scenarios.*existing pins were kept/);
    await expect(confirmation).toBeVisible();
    expect(await stored(page, scenariosKey)).toBe(before);
    await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(pinned(page).getByRole("button", { name: "Synthetic retained scenario", exact: true })).toBeVisible();
  });
});
