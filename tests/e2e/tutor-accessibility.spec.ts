import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // Exercise conversation announcements without contacting a model provider.
  await page.route("**/api/tutor", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ text: "A loan creates a matching deposit." }),
  }));
});

const failureCases = [
  {
    name: "burst limit",
    status: 429,
    body: { error: "rate_limited", scope: "minute" },
    message: "You’re asking questions too quickly. Please wait a minute and try again.",
  },
  {
    name: "daily request limit",
    status: 429,
    body: { error: "rate_limited", scope: "day" },
    message: "You’ve reached your daily tutor request limit. Please try again later.",
  },
  {
    name: "shared budget limit",
    status: 429,
    body: { error: "daily_budget_exceeded" },
    message: "The tutor has reached its shared daily budget. Please try again after midnight UTC.",
  },
  {
    name: "unavailable service",
    status: 503,
    body: { error: "tutor_unavailable" },
    message: "The tutor is temporarily unavailable. Please try again later.",
  },
] as const;

for (const { name, status, body, message } of failureCases) {
  test(`the tutor explains a ${name} and lets the learner try again`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.route("**/api/tutor", (route) => route.fulfill({ status, json: body }));
    await page.goto("/nodes/A3");
    await page.getByRole("button", { name: "Open tutor", exact: true }).press("Enter");
    const panel = page.getByRole("dialog", { name: "Causeway tutor", exact: true });
    await expect(panel.getByText("Questions go to Anthropic. Leave out personal information.")).toBeVisible();
    const question = panel.getByRole("textbox", { name: "Question for the tutor", exact: true });
    await question.fill("What changes when a bank makes a loan?");
    await question.press("Enter");
    const conversation = panel.getByRole("log", { name: "Tutor conversation" });
    await expect(conversation.getByText(message, { exact: true })).toBeVisible();
    await expect(conversation).toHaveAttribute("aria-busy", "false");
    await expect(question).toBeEditable();
    await expect(question).toBeFocused();
  });
}

test("desktop tutor lets the learner return to the page and restores its trigger on dismissal", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/nodes/A3?l=2");
  const trigger = page.getByRole("button", { name: "Open tutor", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: "Causeway tutor", exact: true });
  const question = panel.getByRole("textbox", { name: "Question for the tutor", exact: true });
  await expect(question).toBeFocused();
  await expect(panel).not.toHaveAttribute("aria-modal", "true");

  // A nonmodal tutor must allow normal page use without closing the conversation.
  await question.press("Tab");
  await expect.poll(() => panel.evaluate((element) => element.contains(document.activeElement))).toBe(false);
  const search = page.getByRole("button", { name: "Open search", exact: true });
  await search.focus();
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toBeVisible();
  await question.fill("Explain the loan mechanism.");
  await question.press("Enter");
  const conversation = panel.getByRole("log", { name: "Tutor conversation", exact: true });
  await expect(conversation).toHaveAttribute("aria-live", "polite");
  await expect(conversation.getByText("A loan creates a matching deposit.", { exact: true })).toBeVisible();
  await expect(question).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await trigger.press("Enter");
  await expect(conversation.getByText("A loan creates a matching deposit.", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Close tutor", exact: true }).click();
  await expect(trigger).toBeFocused();
});

for (const width of [320, 390]) {
  test(`mobile tutor contains focus and fits at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/nodes/A3?l=2");
    const trigger = page.getByRole("button", { name: "Open tutor", exact: true });
    await trigger.focus();
    await trigger.press("Enter");
    const panel = page.getByRole("dialog", { name: "Causeway tutor", exact: true });
    await expect(panel).toHaveAttribute("aria-modal", "true");
    const close = panel.getByRole("button", { name: "Close tutor", exact: true });
    await expect(close).toBeFocused();
    const question = panel.getByRole("textbox", { name: "Question for the tutor", exact: true });
    await question.fill("A synthetic learning question.");
    const ask = panel.getByRole("button", { name: "Ask", exact: true });
    await ask.focus();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(ask).toBeFocused();
    // The underlying page is unavailable to the accessibility tree while modal.
    await expect(page.getByRole("button", { name: "Open search", exact: true })).toHaveCount(0);
    for (const control of [panel, question, ask]) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      expect(box!.y + box!.height).toBeLessThanOrEqual(740);
    }
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(page.getByRole("button", { name: "Open search", exact: true })).toBeVisible();
  });
}

test("an open desktop tutor becomes modal when the viewport narrows", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/nodes/A3?l=2");
  await page.getByRole("button", { name: "Open tutor", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Causeway tutor", exact: true });
  const question = panel.getByRole("textbox", { name: "Question for the tutor", exact: true });
  await expect(question).toBeFocused();
  await page.getByRole("button", { name: "Open search", exact: true }).focus();
  await page.setViewportSize({ width: 390, height: 740 });
  await expect(page.getByRole("button", { name: "Open search", exact: true })).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Close tutor", exact: true })).toBeFocused();
  await question.focus();
  await question.press("Tab");
  await expect(panel.getByRole("button", { name: "Close tutor", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Open tutor", exact: true })).toBeFocused();
});

test("narrowing the page leaves an existing search modal in control", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/nodes/A3?l=2");
  await page.getByRole("button", { name: "Open tutor", exact: true }).click();
  const tutor = page.getByRole("dialog", { name: "Causeway tutor", exact: true, includeHidden: true });
  await tutor.getByRole("textbox", { name: "Question for the tutor", exact: true }).fill("Synthetic retained draft.");
  await page.getByRole("button", { name: "Open search", exact: true }).click();
  const search = page.getByRole("dialog", { name: "Search Causeway", exact: true });
  const input = search.getByRole("combobox");
  await expect(input).toBeFocused();
  await page.setViewportSize({ width: 390, height: 740 });
  await expect(tutor).toHaveCount(0);
  await expect(input).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);
  await page.getByRole("button", { name: "Open tutor", exact: true }).click();
  await expect(tutor.getByRole("textbox", { name: "Question for the tutor", exact: true })).toHaveValue("Synthetic retained draft.");
});
