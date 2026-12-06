import { expect, test } from "@playwright/test";

const storageKey = "causeway.playbook.v1";
const legacy = { version: 1, housing: "buying-soon", debt: "moderate", notes: "Synthetic prior decision." };
const reasoning = {
  Exposure: "Monthly housing costs",
  Assumptions: "Current income holds before the shock",
  "Expected consequences": "A floating rate increases the payment",
  "Stress case": "Test lower income alongside the rate shock",
  Rationale: "Keep a cushion for essential bills",
  "Revisit trigger": "A revised written offer",
};

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 720 }]) {
  test(`rates to a saved Playbook decision at ${viewport.width}px`, async ({ page, browser, baseURL }) => {
    await page.setViewportSize(viewport);
    await page.addInitScript(({ key, seed }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed));
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => {} } });
    }, { key: storageKey, seed: legacy });
    await page.goto("/regime");
    await page.getByRole("link", { name: "Open dashboard snapshot in Lab" }).click();
    await page.getByRole("button", { name: "Use shared scenario" }).click();
    const references = page.locator("details").filter({ hasText: "sources and assumptions" }).first();
    await references.locator("summary").click();
    await expect(references.getByText(/Offline illustration|FRED reference/).first()).toBeVisible();
    const rates = page.getByRole("slider", { name: /Money · Fed funds/ });
    const initial = await rates.inputValue();
    await rates.press("ArrowRight");
    await expect(rates).not.toHaveValue(initial);
    const revised = Number(await rates.inputValue());

    const stress = page.getByRole("region", { name: "Stress-test a loan" });
    await stress.getByRole("combobox", { name: "Rate terms" }).selectOption("floating");
    await stress.getByRole("slider", { name: /Income decline/ }).press("ArrowRight");
    await stress.getByRole("spinbutton", { name: "Loan balance" }).fill("271823");
    await stress.getByRole("link", { name: /Review this stress case in your Playbook/ }).click();
    const preview = page.getByRole("region", { name: "Lab scenario preview" });
    await expect(preview).toContainText("floating rate");
    await expect(preview).toContainText("5% income decline");
    await expect(preview.getByText(/Offline illustration|FRED reference/).first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Your notes" })).toHaveValue(legacy.notes);
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey)).toEqual(legacy);
    await preview.getByRole("button", { name: "Use scenario in Playbook" }).click();
    await expect(page).toHaveURL(/\/playbook$/);

    for (const axis of ["Housing decision", "Debt structure"]) {
      const group = page.getByRole("group", { name: axis, exact: true });
      await group.getByText("Add your reasoning", { exact: true }).click();
      for (const [label, value] of Object.entries(reasoning)) {
        await group.getByRole("textbox", { name: label, exact: true }).fill(value);
      }
    }
    const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey);
    expect(saved).toMatchObject({ version: 2, housing: legacy.housing, debt: legacy.debt, notes: legacy.notes,
      scenario: { inputs: { fedFunds: revised }, stress: { rateType: "floating", incomePct: 5 } },
      reasoning: { housing: { revisit: reasoning["Revisit trigger"] }, debt: { rationale: reasoning.Rationale } },
    });
    expect(JSON.stringify(saved.scenario)).not.toContain("271823");
    await page.reload();
    await expect(page.getByRole("region", { name: "Decision scenario" })).toContainText("floating rate");
    await expect(page.getByText("2 of 8 axes answered · 2 with complete reasoning", { exact: false })).toBeVisible();
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey)).toEqual(saved);

    await page.getByRole("button", { name: "Share link", exact: true }).click();
    const shareField = page.getByRole("textbox", { name: "Share URL" });
    await expect(shareField).toBeVisible();
    const standardShare = new URL(await shareField.inputValue());
    const read = (url: URL) => JSON.parse(Buffer.from(new URLSearchParams(url.hash.slice(1)).get("state")!, "base64url").toString());
    expect(read(standardShare)).toMatchObject({ notes: "", scenario: saved.scenario });
    expect(read(standardShare).reasoning).toBeUndefined();
    await page.getByRole("checkbox", { name: /Include my reasoning and notes/ }).check();
    await page.getByRole("button", { name: "Share link", exact: true }).click();
    const sharedUrl = await shareField.inputValue();

    const recipient = await browser.newContext({ baseURL, viewport });
    try {
      const shared = await recipient.newPage();
      await shared.goto(sharedUrl);
      await expect(shared.getByRole("heading", { name: "Shared playbook preview" })).toBeVisible();
      await expect(shared.getByRole("textbox", { name: "Your notes" })).toHaveValue(legacy.notes);
      expect(await shared.evaluate((key) => localStorage.getItem(key), storageKey)).toBeNull();
      await shared.getByRole("button", { name: "Import shared playbook" }).click();
      await shared.getByRole("link", { name: /Open scenario in Lab/ }).click();
      await expect(shared.getByRole("slider", { name: /Money · Fed funds/ })).toHaveValue(String(revised));
      await shared.goBack();
      await expect(shared.getByRole("region", { name: "Decision scenario" })).toContainText("floating rate");
      await expect(shared.getByText("2 of 8 axes answered · 2 with complete reasoning", { exact: false })).toBeVisible();
      expect(await shared.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    } finally {
      await recipient.close();
    }
  });
}
