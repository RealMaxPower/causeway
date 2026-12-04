import { expect, test, type Page } from "@playwright/test";

async function openLayer(page: Page, node: string, layer: number) {
  await page.goto(`/nodes/${node}?l=${layer}`);
  // The mounted client records the visit after the controls become interactive.
  await page.waitForFunction(({ node, layer }) => {
    const progress = JSON.parse(localStorage.getItem("causeway.progress.v1") ?? "null");
    return progress?.lastNodeId === node && progress.nodes?.[node]?.layer >= layer;
  }, { node, layer });
}

test("a boundary trade price and equal opportunity costs are distinguishable", async ({ page }) => {
  await openLayer(page, "D1", 2);
  const price = page.getByRole("slider", { name: "Trade price" });
  const readout = page.getByRole("status").filter({ hasText: "Home gives up" });
  await price.press("Home");
  await expect(price).toHaveAttribute("aria-valuetext", "0.75 grain per chip");
  await expect(readout).toContainText("Home trades at its own opportunity cost");
  await page.getByRole("button", { name: "No comparative advantage" }).click();
  await expect(price).toBeDisabled();
  await expect(readout).toContainText("Equal opportunity costs");
});

test("positive net income can offset a trade deficit", async ({ page }) => {
  await openLayer(page, "D2", 2);
  const result = page.getByRole("region", { name: "Build the external accounts" }).getByRole("status");
  await expect(result).toContainText("Net borrowing");
  await page.getByRole("button", { name: "Income offsets the gap" }).click();
  await expect(result).toContainText(/Trade balance\s*−3\.0%/);
  await expect(result).toContainText(/Current account\s*\+1\.0%/);
  await expect(result).toContainText(/Financial account\s*\+1\.0%/);
  await expect(result).toContainText("Net lending");
});

test("withdrawing a loan stops the order until the exporter defers payment", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await openLayer(page, "D3", 2);
  const widget = page.getByRole("region", { name: "Can the order ship?" });
  const result = widget.getByRole("status");
  await expect(result).toContainText(/Importer owes the bank\s*\$70,000/);
  await widget.getByRole("radio", { name: "Bank funds the order" }).press("ArrowRight");
  await expect(result).toContainText("Order waits for financing");
  await expect(result).toContainText("$70,000 short");
  await widget.getByRole("radio", { name: "Bank withdraws funding" }).press("ArrowRight");
  await expect(result).toContainText("Order can ship");
  await expect(result).toContainText(/Exporter receives now\s*\$30,000/);
  await expect(result).toContainText(/Importer owes the exporter\s*\$70,000/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("defense draws down reserves without changing the funding shock", async ({ page }) => {
  await openLayer(page, "D4", 2);
  const widget = page.getByRole("region", { name: "Compare responses to a funding reversal" });
  const scrubber = widget.getByRole("slider", { name: "Simulation period" });
  const result = widget.getByRole("status");
  for (let step = 12; step > 8; step--) await scrubber.press("ArrowLeft");
  await expect(scrubber).toHaveAttribute("aria-valuetext", "Period 8 of 12");
  await expect(result).toContainText(/Net funding flow\s*-44\.4 units/);
  await expect(result).toContainText(/Reserves\s*30\.0 units/);
  await widget.getByRole("radio", { name: "Let the currency move" }).press("ArrowRight");
  await expect(widget.getByRole("radio", { name: "Sell reserves and raise rates" })).toBeChecked();
  await expect(result).toContainText(/Net funding flow\s*-44\.4 units/);
  await expect(result).toContainText(/Reserves\s*21\.7 units/);
  await expect(result).toContainText(/Policy rate\s*8\.0%/);
});

test("the same customs duty can be split across all three parties", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await openLayer(page, "D5", 2);
  const widget = page.getByRole("region", { name: "Who bears the $20 duty?" });
  const result = widget.getByRole("status");
  await widget.getByRole("radio", { name: "Buyer price rises" }).press("ArrowRight");
  await expect(result.getByText("Importer margin", { exact: true }).locator("..")).toContainText("$20 of the duty");
  await widget.getByRole("radio", { name: "Importer absorbs it" }).press("ArrowRight");
  await expect(widget.getByText(/importer pays \$20 to customs/)).toBeVisible();
  await expect(result.getByText("Buyer pays", { exact: true }).locator("..")).toContainText("$10 of the duty");
  await expect(result.getByText("Importer margin", { exact: true }).locator("..")).toContainText("$5 of the duty");
  await expect(result.getByText("Exporter receives", { exact: true }).locator("..")).toContainText("$5 of the duty");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

const checks = [
  { node: "D1", key: "costs-v1", correct: /stays at 0\.75 sacks/ },
  { node: "D2", key: "accounts-v1", correct: /surplus of 3% and net lending/ },
  { node: "D3", key: "credit-v1", correct: /\$15,000 in extra cash/ },
  { node: "D4", key: "rollover-v1", correct: /2\.5 million units of local currency/ },
  { node: "D5", key: "invoice-v1", correct: /remits \$12 and its margin falls by \$5/ },
];

for (const { node, key, correct } of checks) {
  test(`${node} loads its versioned check and explains the transfer answer`, async ({ page }) => {
    await openLayer(page, node, 3);
    const check = page.locator(`[id="${node}:${key}"]`);
    await check.getByRole("radio", { name: correct }).check();
    await check.getByRole("button", { name: "Check answer" }).click();
    await expect(check.getByRole("status")).toContainText("Correct.");
  });
}
