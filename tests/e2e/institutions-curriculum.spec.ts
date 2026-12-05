import { expect, test, type Page } from "@playwright/test";

async function openLayer(page: Page, node: string, layer: number) {
  await page.goto("/nodes/" + node + "?l=" + layer);
  // Wait for the lesson client to mount before using keyboard controls.
  await page.waitForFunction(({ node, layer }) => {
    const progress = JSON.parse(localStorage.getItem("causeway.progress.v1") ?? "null");
    return progress?.lastNodeId === node && progress.nodes?.[node]?.layer >= layer;
  }, { node, layer });
}

test("different starting debts move toward the same long-run ratio", async ({ page }) => {
  await openLayer(page, "E1", 2);
  const widget = page.getByRole("region", { name: "Project the debt-to-GDP ratio" });
  const result = widget.getByRole("status");
  await expect(widget.getByRole("button", { name: "Growth beats rates" })).toHaveAttribute("aria-pressed", "true");
  await expect(result).toContainText("Debt ratio rises");
  await expect(result).toContainText(/Year 30\s*113\.8%/);
  await expect(result).toContainText(/Long run under the same assumptions\s*139\.3%/);
  await widget.getByText("Read chart data", { exact: true }).press("Enter");
  const table = widget.getByRole("table", { name: "Annual debt-to-GDP ratios" });
  await expect(table.getByRole("row").last()).toContainText("113.8%");
  await widget.getByRole("slider", { name: "Starting debt (% of GDP)" }).press("End");
  await expect(result).toContainText("Debt ratio falls");
  await expect(result).toContainText(/Long run under the same assumptions\s*139\.3%/);
  await expect(table.getByRole("row").last()).toContainText("217.5%");
});

test("the debt chart shows a finite value above the old 400 percent ceiling", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await openLayer(page, "E1", 2);
  const widget = page.getByRole("region", { name: "Project the debt-to-GDP ratio" });
  await widget.getByRole("slider", { name: "Nominal interest rate" }).press("End");
  await widget.getByRole("slider", { name: "Nominal GDP growth" }).press("Home");
  await widget.getByRole("slider", { name: "Primary balance (% of GDP)" }).press("Home");
  await expect(widget.getByRole("status")).toContainText(/Year 30\s*1686\.0%/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("compare both mandates while employment stays weak and inflation changes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await openLayer(page, "E2", 2);
  const widget = page.getByRole("region", { name: "Weigh the same signals at two central banks" });
  const result = widget.getByRole("status");
  await expect(result).toContainText("Above target");
  await expect(result).toContainText("Hiring slows and unemployment rises");
  await expect(result).toContainText("Weigh persistent inflation against the risk of further job losses");
  await widget.getByRole("radio", { name: "High inflation, weaker jobs" }).press("ArrowRight");
  await expect(result).toContainText("Near target");
  await expect(result).toContainText("Hiring slows and unemployment rises");
  await expect(result).toContainText("Give more weight to employment");
  await expect(result).toContainText("weaker demand could push inflation below target");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("the institution exercise explains choices and clears feedback when the case changes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await openLayer(page, "E3", 2);
  const widget = page.getByRole("region", { name: "Match the request to an institution" });
  const button = widget.getByRole("button", { name: "Check answer" });
  const result = widget.getByRole("status");
  await expect(button).toBeDisabled();
  await widget.getByRole("radio", { name: "World Bank" }).check();
  await button.press("Enter");
  await expect(result).toContainText("Try another institution.");
  await expect(result).toContainText("country-wide shortage of foreign currency");
  await widget.getByRole("radio", { name: "World Bank" }).press("ArrowLeft");
  await expect(result).toBeEmpty();
  await button.press("Enter");
  await expect(result).toContainText("Correct.");
  await expect(result).toContainText("external financing gap");

  for (const [caseName, institution, explanation] of [
    ["Water infrastructure", "World Bank", "finance long-term development"],
    ["Bank supervision", "BIS", "Authorities implement them"],
    ["Trade dispute", "WTO", "request a WTO panel"],
  ]) {
    await widget.getByRole("button", { name: caseName }).press("Enter");
    await expect(result).toBeEmpty();
    await expect(button).toBeDisabled();
    await widget.getByRole("radio", { name: institution, exact: true }).check();
    await button.press("Enter");
    await expect(result).toContainText("Correct.");
    await expect(result).toContainText(explanation);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("reserve holdings and currency turnover keep their dates and denominators when the measure changes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await openLayer(page, "E4", 2);
  const widget = page.getByRole("region", { name: "Compare four currencies across two measures" });
  const reading = widget.getByRole("status");
  await expect(reading).toContainText("IMF COFER · 2026 Q2");
  await expect(reading).toContainText("end of the quarter");
  await expect(widget.getByText("56.70%", { exact: true })).toBeVisible();
  await expect(widget.getByText("2.11%", { exact: true })).toBeVisible();
  await widget.getByRole("radio", { name: "Reserve holdings" }).press("ArrowRight");
  await expect(widget.getByRole("radio", { name: "FX trading" })).toBeChecked();
  await expect(reading).toContainText("BIS Triennial Survey · April 2025");
  await expect(reading).toContainText("add up to 200%");
  await expect(widget.getByText("89.1%", { exact: true })).toBeVisible();
  await expect(widget.getByText("8.6%", { exact: true })).toBeVisible();
  await expect(widget.getByText("56.70%", { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("the same payment instruction can lead to settlement, blocking, or rejection", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await openLayer(page, "E5", 2);
  const widget = page.getByRole("region", { name: "Follow one payment through a U.S. correspondent" });
  const stages = widget.getByRole("status");
  await expect(stages).toContainText("Payment settles");
  await expect(stages).toContainText("The receiving bank credits the supplier.");

  await widget.getByRole("radio", { name: "No applicable prohibition" }).press("ArrowRight");
  await expect(stages).toContainText("The message arrives in every case.");
  await expect(stages).toContainText("Funds are frozen");
  await expect(stages).toContainText("holds the funds in a blocked account");

  await widget.getByRole("radio", { name: "Blocking required", exact: true }).press("ArrowRight");
  await expect(stages).toContainText("The message arrives in every case.");
  await expect(stages).toContainText("Payment is rejected");
  await expect(stages).toContainText("returns the funds to the sender");
  await expect(stages.getByRole("heading", { name: "Funds are frozen" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

const checks = [
  { node: "E1", key: "starting-debt-v1", correct: /50% ratio rises and the 100% ratio falls/ },
  { node: "E2", key: "mandate-tradeoff-v2", correct: /The ECB can weigh the projected undershoot/ },
  { node: "E3", key: "domestic-standard-v1", correct: /jurisdiction puts the standard into law or regulation/ },
  { node: "E4", key: "reserve-share-v2", correct: /smaller share of official portfolios and a larger share of trading/ },
  { node: "E5", key: "reserve-custody-v2", correct: /owner still holds title, but the custodian cannot transfer/ },
];

for (const { node, key, correct } of checks) {
  test(node + " checks a new application of the lesson", async ({ page }) => {
    await openLayer(page, node, 3);
    const check = page.locator("[id='" + node + ":" + key + "']");
    await check.getByRole("radio", { name: correct }).check();
    await check.getByRole("button", { name: "Check answer" }).click();
    await expect(check.getByRole("status")).toContainText("Correct.");
  });
}
