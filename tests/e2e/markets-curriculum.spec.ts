import { expect, test } from "@playwright/test";

test("the supply-cost slider shows a higher price and fewer trades", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/nodes/B1?l=2");
  const result = page.getByRole("status").filter({ hasText: "Clearing price" });
  await expect(result).toContainText("Clearing price $60 · 40 units traded");
  await page.getByRole("slider", { name: "Supply cost" }).press("End");
  await expect(result).toContainText("Clearing price $75 · 25 units traded");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("price discovery reads out the selected price and a zero-noise comparison", async ({ page }) => {
  await page.goto("/nodes/B2?l=2");
  const result = page.getByRole("status").filter({ hasText: "Clearing price" });
  await page.getByRole("button", { name: "Higher bids" }).click();
  await expect(result).toContainText("Clearing price $59.80");
  await expect(result).toContainText("Zero-noise benchmark $59");
  await page.getByRole("slider", { name: "Order noise" }).press("Home");
  await expect(result).toContainText("Clearing price $59");
  await expect(result).not.toContainText("Clearing price $59.80");
});

test("diagnosing market failures gives feedback and resets answers when the case changes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/nodes/B3?l=2");
  const widget = page.getByRole("region", { name: "Diagnose the market failure" });
  const feedback = widget.getByRole("status");
  await widget.getByRole("radio", { name: "Public good" }).check();
  await expect(feedback).toContainText("Who pays for the damage");
  await widget.getByRole("radio", { name: "Public good" }).press("ArrowLeft");
  await expect(feedback).toContainText("The cost spills onto households");

  await widget.getByRole("radio", { name: "Factory runoff" }).press("ArrowRight");
  await expect(widget.getByRole("radio", { name: "Flood siren" })).toBeChecked();
  await expect(feedback).toBeEmpty();
  await widget.getByRole("radio", { name: "Public good" }).check();
  await expect(feedback).toContainText("People who do not pay can still benefit");
  await widget.getByRole("radio", { name: "Used laptop" }).check();
  await widget.getByRole("radio", { name: "Asymmetric information" }).check();
  await expect(feedback).toContainText("Buyers discount offers");
  await widget.getByRole("radio", { name: "Local broadband" }).check();
  await widget.getByRole("radio", { name: "Market power" }).check();
  await expect(feedback).toContainText("Few substitutes");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("the allocation rules change recipients but fill the same two appointments", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/nodes/B4?l=2");
  const widget = page.getByRole("region", { name: "Allocate two repair appointments" });
  const result = widget.getByRole("status");
  await expect(result).toContainText("Buyer B and Buyer D get the appointments");
  await expect(result).toContainText("2 appointments filled at $52.50 each");
  await widget.getByRole("radio", { name: "Price", exact: true }).press("ArrowRight");
  await expect(result).toContainText("Buyer A and Buyer D get the appointments");
  await widget.getByRole("radio", { name: "Queue" }).press("ArrowRight");
  await expect(result).toContainText("Buyer C and Buyer D get the appointments");
  await expect(result).toContainText("2 appointments filled at $25.00 each");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

const checks = [
  { node: "B1", key: "harvest-v1", correct: /Price rises and fewer crates/ },
  { node: "B2", key: "signal-v1", correct: /Butter now costs more/ },
  { node: "B3", key: "battery-v1", correct: /Buyers can distinguish battery quality/ },
  { node: "B4", key: "pickup-v1", correct: /The two recipients can change/ },
];

for (const { node, key, correct } of checks) {
  test(`${node} loads the versioned transfer check and explains a correct answer`, async ({ page }) => {
    await page.goto(`/nodes/${node}?l=3`);
    const check = page.locator(`[id="${node}:${key}"]`);
    await check.getByRole("radio", { name: correct }).check();
    await check.getByRole("button", { name: "Check answer" }).click();
    await expect(check.getByRole("status")).toContainText("Correct.");
  });
}
