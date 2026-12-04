import { expect, test, type Page } from "@playwright/test";

async function openLayer(page: Page, node: string, layer: number) {
  await page.goto(`/nodes/${node}?l=${layer}`);
  // The visit is recorded by the mounted client. SSR controls may be visible sooner.
  await page.waitForFunction(({ node, layer }) => {
    const progress = JSON.parse(localStorage.getItem("causeway.progress.v1") ?? "null");
    return progress?.lastNodeId === node && progress.nodes?.[node]?.layer >= layer;
  }, { node, layer });
}

test("GDP displays net imports as a subtraction and reports rebuilding separately", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await openLayer(page, "C1", 2);
  await expect(page.getByText(/Spending \$29\.7T and net exports −\$0\.9T give GDP of \$28\.8T/)).toBeVisible();
  await page.getByRole("button", { name: "Disaster year" }).click();
  const result = page.getByRole("status").filter({ hasText: "Headline GDP" });
  await expect(result).toContainText("$31.1T");
  await expect(result).toContainText("$31.4T");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("the phase clock reports preset and keyboard positions in text", async ({ page }) => {
  await openLayer(page, "C2", 2);
  const scrub = page.getByRole("slider", { name: "Cycle position" });
  await page.getByRole("button", { name: "After the permits peak" }).click();
  await expect(scrub).toHaveValue("700");
  await expect(page.getByText("Permits have started falling while production is still rising.", { exact: true })).toBeVisible();
  await scrub.press("Home");
  await expect(scrub).toHaveAttribute("aria-valuetext", /Early expansion, 0%/);
});

test("the same unemployment rate can hide different causes and labor force changes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await openLayer(page, "C3", 2);
  const widget = page.getByRole("region", { name: "What changed in the labor market?" });
  const result = widget.getByRole("status");
  const between = widget.getByRole("radio", { name: "People between jobs" });
  const mismatch = widget.getByRole("radio", { name: "Jobs and skills mismatch" });
  await expect(result).toContainText("Unemployment rate 10.0%");
  await between.press("ArrowRight");
  await expect(mismatch).toBeChecked();
  await expect(widget.getByText(/This points to structural unemployment/)).toBeVisible();
  await mismatch.press("ArrowRight");
  await expect(widget.getByText(/This points to cyclical unemployment/)).toBeVisible();
  await expect(result).toContainText("Unemployment rate 10.0%");

  await widget.getByRole("radio", { name: "Starting counts" }).press("ArrowRight");
  await expect(result).toContainText("Unemployment rate 5.0%");
  await expect(result).toContainText("Participation rate 83.3%");
  await widget.getByRole("radio", { name: "Five find jobs" }).press("ArrowRight");
  await expect(result).toContainText("Unemployment rate 5.3%");
  await expect(result).toContainText("Participation rate 79.2%");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("equal inflation pressure scores show different sources and allow rising expectations", async ({ page }) => {
  await openLayer(page, "C4", 2);
  const readout = page.getByRole("status").filter({ hasText: "Illustrative pressure score" });
  await page.getByRole("button", { name: "Demand surge" }).click();
  await expect(readout.getByText("30", { exact: true })).toBeVisible();
  await expect(readout).toContainText("Demand-led · Stable expectations");
  await page.getByRole("button", { name: "Supply disruption" }).click();
  await expect(readout.getByText("30", { exact: true })).toBeVisible();
  await expect(readout).toContainText("Supply-led · Stable expectations");
  await page.getByRole("button", { name: "Rising expectations" }).click();
  await expect(readout).toContainText("Supply-led · Rising expectations");
});

test("a modeled rate cut displays the inflation response at its midpoint", async ({ page }) => {
  await openLayer(page, "C5", 2);
  const timeline = page.getByRole("slider", { name: "Months after the policy change" });
  const coreInflation = page.getByText("Core CPI YoY", { exact: true }).locator("..");
  await expect(page.getByRole("slider", { name: "Hypothetical policy-rate change" })).toHaveValue("-100");
  await timeline.press("Home");
  await expect(coreInflation.getByText("2.60%", { exact: true })).toBeVisible();
  await timeline.press("End");
  for (let month = 24; month > 18; month--) await timeline.press("ArrowLeft");
  await expect(timeline).toHaveValue("18");
  await expect(coreInflation.getByText("2.70%", { exact: true })).toBeVisible();
});

const checks = [
  { node: "C1", key: "grain-v1", correct: /including the new bread/ },
  { node: "C2", key: "turn-v1", correct: /Activity may already have passed a trough/ },
  { node: "C3", key: "search-v1", correct: /It falls to about 11%/ },
  { node: "C4", key: "inputs-v1", correct: /A supply disruption is raising prices/ },
  { node: "C5", key: "rates-v1", correct: /already took the expected rate path into account/ },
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
