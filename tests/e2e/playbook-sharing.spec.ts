import { expect, test, type Page } from "@playwright/test";

const storageKey = "causeway.playbook.v1";
const localNote = "Synthetic saved draft.";
const sharedNote = "Synthetic shared draft.";
const shared = {
  regime: "easing", saving: null, housing: null, career: null,
  purchases: null, currency: null, debt: null, portfolio: null,
  notes: sharedNote, lastEditedAt: null,
};
const encoded = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const notes = (page: Page) => page.getByRole("textbox", { name: "Your notes", exact: true });
const preview = (page: Page) => page.getByRole("heading", { name: "Shared playbook preview", exact: true });

async function stored(page: Page) {
  return page.evaluate((key) => localStorage.getItem(key), storageKey);
}

async function saveLocalDraft(page: Page) {
  await page.goto("/playbook");
  await page.getByRole("radio", { name: /Tightening — hikes still ahead/i }).check();
  await notes(page).fill(localNote);
  await expect.poll(async () => JSON.parse((await stored(page)) ?? "null")?.notes).toBe(localNote);
}

async function rejectClipboard(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("Synthetic clipboard denial")) },
    });
  });
}

test.describe("Shared Playbook ownership", () => {
  test("a shared link previews without replacing either browser's saved work", async ({ browser, baseURL }) => {
    const sender = await browser.newContext({ baseURL });
    const recipient = await browser.newContext({ baseURL });
    try {
      const sendingPage = await sender.newPage();
      await rejectClipboard(sendingPage);
      await sendingPage.goto("/playbook");
      await sendingPage.getByRole("radio", { name: /Easing — cuts in the pipeline/i }).check();
      await notes(sendingPage).fill(sharedNote);
      await expect.poll(async () => JSON.parse((await stored(sendingPage)) ?? "null")?.notes).toBe(sharedNote);
      await sendingPage.getByRole("checkbox", { name: /Include my reasoning and notes/ }).check();
      await sendingPage.getByRole("button", { name: "Share link", exact: true }).click();
      const shareUrl = sendingPage.getByRole("textbox", { name: "Share URL", exact: true });
      await expect(shareUrl).toBeVisible();
      const url = await shareUrl.inputValue();

      const receivingPage = await recipient.newPage();
      await saveLocalDraft(receivingPage);
      const before = await stored(receivingPage);
      const payload = new URLSearchParams(new URL(url).hash.slice(1)).get("state")!;
      expect(payload).toBeTruthy();
      let sharedPayloadSent = false;
      receivingPage.on("request", (request) => {
        const data = request.url() + (request.postData() ?? "");
        if (data.includes(payload) || data.includes(sharedNote)) sharedPayloadSent = true;
      });
      await receivingPage.goto(url);
      await expect(preview(receivingPage)).toBeVisible();
      await expect(notes(receivingPage)).toHaveValue(sharedNote);
      await expect(notes(receivingPage)).toBeDisabled();
      expect(await stored(receivingPage)).toBe(before);
      expect(JSON.parse((await stored(sendingPage)) ?? "null")?.notes).toBe(sharedNote);
      await receivingPage.waitForLoadState("networkidle");
      expect(sharedPayloadSent).toBe(false);

      await receivingPage.getByRole("button", { name: "Keep my playbook", exact: true }).click();
      await expect(receivingPage).toHaveURL(/\/playbook$/);
      await expect(notes(receivingPage)).toHaveValue(localNote);
      await receivingPage.reload();
      await expect(notes(receivingPage)).toHaveValue(localNote);
      await expect(receivingPage.getByRole("radio", { name: /Tightening — hikes still ahead/i })).toBeChecked();
    } finally {
      await sender.close();
      await recipient.close();
    }
  });

  test("imported edits and reset survive reload without reapplying the shared URL", async ({ page }) => {
    await saveLocalDraft(page);
    await page.goto(`/playbook?state=${encoded(shared)}&view=synthetic#draft`);
    await expect(preview(page)).toBeVisible();
    await page.getByRole("button", { name: "Import shared playbook", exact: true }).click();
    await expect(page).toHaveURL(/\/playbook\?view=synthetic#draft$/);
    await expect(notes(page)).toBeEnabled();
    await notes(page).fill("Synthetic edited import.");
    await expect.poll(async () => JSON.parse((await stored(page)) ?? "null")?.notes).toBe("Synthetic edited import.");
    await page.reload();
    await expect(notes(page)).toHaveValue("Synthetic edited import.");
    await expect(preview(page)).toHaveCount(0);

    await page.getByRole("button", { name: "Reset", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Clear playbook", exact: true }).click();
    await expect(notes(page)).toHaveValue("");
    await expect.poll(async () => JSON.parse((await stored(page)) ?? "null")?.notes).toBe("");
    await page.reload();
    await expect(notes(page)).toHaveValue("");
    await expect(page.getByText(/Answer at least one axis above to see your playbook/i)).toBeVisible();
  });

  test("back and forward switch previews without adopting them", async ({ page }) => {
    await saveLocalDraft(page);
    const before = await stored(page);
    const first = `/playbook?state=${encoded(shared)}`;
    const second = `/playbook?state=${encoded({ ...shared, notes: "Synthetic second preview." })}`;
    await page.evaluate((url) => window.history.pushState(null, "", url), first);
    await expect(preview(page)).toBeVisible();
    await expect(notes(page)).toHaveValue(sharedNote);
    await page.evaluate((url) => window.history.pushState(null, "", url), second);
    await expect(notes(page)).toHaveValue("Synthetic second preview.");
    await page.goBack();
    await expect(notes(page)).toHaveValue(sharedNote);
    await page.goBack();
    await expect(preview(page)).toHaveCount(0);
    await expect(notes(page)).toHaveValue(localNote);
    await page.goForward();
    await expect(preview(page)).toBeVisible();
    await expect(notes(page)).toHaveValue(sharedNote);
    expect(await stored(page)).toBe(before);
  });

  test("fragment previews follow hash navigation and settle without discarding unrelated parameters", async ({ page }) => {
    await saveLocalDraft(page);
    const before = await stored(page);
    await page.goto(`/playbook?view=synthetic#state=${encoded(shared)}&section=notes`);
    await expect(preview(page)).toBeVisible();
    await expect(notes(page)).toHaveValue(sharedNote);
    await page.goto(`/playbook?view=synthetic#state=${encoded({ ...shared, notes: "Synthetic second fragment." })}&section=notes`);
    await expect(notes(page)).toHaveValue("Synthetic second fragment.");
    await page.goBack();
    await expect(notes(page)).toHaveValue(sharedNote);
    await page.goForward();
    await expect(notes(page)).toHaveValue("Synthetic second fragment.");
    expect(await stored(page)).toBe(before);
    await page.getByRole("button", { name: "Keep my playbook", exact: true }).click();
    await expect(page).toHaveURL(/\/playbook\?view=synthetic#section=notes$/);
    await expect(notes(page)).toHaveValue(localNote);
  });

  for (const [kind, query] of [
    ["encoding", "state=invalid-payload"],
    ["shape", `state=${encoded(null)}`],
    ["future version", `state=${encoded({ ...shared, version: 99 })}`],
    ["duplicate key", `state=${encoded(shared)}&state=${encoded(shared)}`],
    ["query and fragment conflict", `state=${encoded(shared)}#state=${encoded(shared)}`],
  ]) {
    test(`invalid shared input preserves saved work: ${kind}`, async ({ page }) => {
      await saveLocalDraft(page);
      const before = await stored(page);
      await page.goto(`/playbook?${query}`);
      await expect(page.getByText("This shared playbook could not be read. Your saved playbook is unchanged.", { exact: true })).toBeVisible();
      await expect(notes(page)).toHaveValue(localNote);
      expect(await stored(page)).toBe(before);
      await expect(preview(page)).toHaveCount(0);
    });
  }

  test("clipboard rejection exposes the exact selectable URL without changing browser history", async ({ page }) => {
    await rejectClipboard(page);
    await saveLocalDraft(page);
    const originalUrl = page.url();
    await page.getByRole("button", { name: "Share link", exact: true }).click();
    const fallback = page.getByRole("textbox", { name: "Share URL", exact: true });
    await expect(fallback).toBeVisible();
    await expect(fallback).toHaveAttribute("readonly", "");
    const url = new URL(await fallback.inputValue());
    expect(url.origin).toBe(new URL(originalUrl).origin);
    expect(url.pathname).toBe("/playbook");
    expect(url.searchParams.has("state")).toBe(false);
    const fragment = new URLSearchParams(url.hash.slice(1));
    const payload = JSON.parse(Buffer.from(fragment.get("state")!, "base64url").toString());
    expect(payload.notes).toBe("");
    expect(payload.reasoning).toBeUndefined();
    await fallback.focus();
    await fallback.press("ControlOrMeta+A");
    expect(await fallback.evaluate((input: HTMLInputElement) => input.selectionEnd! - input.selectionStart!)).toBe((await fallback.inputValue()).length);
    expect(page.url()).toBe(originalUrl);
  });

  test("missing clipboard support also exposes a fragment share URL", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    });
    await saveLocalDraft(page);
    await page.getByRole("button", { name: "Share link", exact: true }).click();
    const fallback = page.getByRole("textbox", { name: "Share URL", exact: true });
    await expect(fallback).toBeVisible();
    const url = new URL(await fallback.inputValue());
    expect(url.searchParams.has("state")).toBe(false);
    expect(new URLSearchParams(url.hash.slice(1)).has("state")).toBe(true);
    await expect(page).toHaveURL(/\/playbook$/);
  });

  test("unavailable storage keeps the form usable and reports session-only changes", async ({ page }) => {
    await page.addInitScript(() => {
      for (const method of ["getItem", "setItem", "removeItem"]) {
        Object.defineProperty(Storage.prototype, method, { configurable: true, value: () => { throw new Error("Synthetic storage denial"); } });
      }
    });
    await rejectClipboard(page);
    await page.goto("/playbook");
    await notes(page).fill("Synthetic session-only draft.");
    await expect(page.getByText(/Changes are only available in this tab/)).toBeVisible();
    await page.getByRole("button", { name: "Share link", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Share URL", exact: true })).toBeVisible();
    await expect(notes(page)).toHaveValue("Synthetic session-only draft.");
  });

  test("failed import storage write leaves the saved draft and preview URL intact", async ({ page }) => {
    await saveLocalDraft(page);
    const before = await stored(page);
    await page.addInitScript(() => {
      Object.defineProperty(Storage.prototype, "setItem", { configurable: true, value: () => { throw new Error("Synthetic storage denial"); } });
    });
    await page.goto(`/playbook?state=${encoded(shared)}`);
    await expect(preview(page)).toBeVisible();
    await page.getByRole("button", { name: "Import shared playbook", exact: true }).click();
    await expect(page.getByText(/Changes are only available in this tab|could not be saved/i)).toBeVisible();
    await expect(preview(page)).toBeVisible();
    await expect(page).toHaveURL(/\?state=/);
    expect(await stored(page)).toBe(before);
  });
});
