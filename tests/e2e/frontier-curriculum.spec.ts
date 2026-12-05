import { expect, test, type Page } from "@playwright/test";

async function openLayer(page: Page, node: string, layer: number) {
  await page.goto("/nodes/" + node + "?l=" + layer);
  await page.waitForFunction(({ node, layer }) => {
    const progress = JSON.parse(localStorage.getItem("causeway.progress.v1") ?? "null");
    return progress?.lastNodeId === node && progress.nodes?.[node]?.layer >= layer;
  }, { node, layer });
}

test.describe("Frontier working models at 320 pixels", () => {
  test.use({ viewport: { width: 320, height: 780 } });

  test.afterEach(async ({ page }) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test("the same grouped Gini is visible beside different income shares", async ({ page }) => {
    await openLayer(page, "G1", 2);
    const widget = page.getByRole("region", { name: "Compare income distributions with the same Gini" });
    const result = widget.getByRole("status");
    await expect(result.getByText("0.398", { exact: true })).toHaveCount(2);
    await expect(result).toContainText(/Bottom half share\s*20%/);
    await expect(result).toContainText(/Bottom half share\s*25%/);
    await expect(result).toContainText(/Top tenth share\s*27%/);
    await expect(result).toContainText(/Top tenth share\s*35%/);
    const topShare = widget.getByRole("button", { name: "Top tenth gets more" });
    await topShare.press("Enter");
    await expect(topShare).toHaveAttribute("aria-pressed", "true");
    await expect(result.getByText("0.398", { exact: true })).toHaveCount(1);
    await expect(result).toContainText(/Top tenth share\s*35%/);
  });

  test("energy costs respond separately to fuel, financing, and delivery", async ({ page }) => {
    await openLayer(page, "G2", 2);
    const widget = page.getByRole("region", { name: "Compare electricity supply costs" });
    const table = widget.getByRole("table", { name: "Supply cost per delivered MWh" });
    const repaying = table.getByRole("row", { name: /^Years 1–20/ });
    const repaid = table.getByRole("row", { name: /^After repayment/ });
    await expect(repaying.locator("td")).toHaveText(["$75.00", "$86.03"]);
    await widget.getByRole("slider", { name: "Annual financing rate" }).press("Home");
    await expect(repaying.locator("td")).toHaveText(["$75.00", "$60.00"]);
    await expect(repaid.locator("td")).toHaveText(["$75.00", "$25.00"]);
    await widget.getByRole("button", { name: "Higher fuel cost" }).press("Enter");
    await expect(repaying.locator("td")).toHaveText(["$115.00", "$86.03"]);
    await widget.getByRole("button", { name: "Higher delivery cost" }).press("Enter");
    await expect(repaid.locator("td")).toHaveText(["$75.00", "$85.00"]);
  });

  test("the age profile uses working-age counts and responds to added residents", async ({ page }) => {
    await openLayer(page, "G3", 2);
    const widget = page.getByRole("region", { name: "Compare population age profiles" });
    const ratios = widget.getByRole("status");
    await expect(widget.getByText("60–64", { exact: true })).toBeVisible();
    await expect(widget.getByText("65–69", { exact: true })).toBeVisible();
    await expect(ratios).toContainText(/Old-age dependency ratio\s*32\.2 aged 65\+ per 100 aged 15–64/);
    await widget.getByRole("button", { name: "Lower fertility" }).press("Enter");
    await expect(ratios).toContainText(/Old-age dependency ratio\s*56\.8/);
    await widget.getByRole("button", { name: "Add working-age adults" }).press("Enter");
    await expect(ratios).toContainText(/Old-age dependency ratio\s*53\.1/);
    await widget.getByRole("slider", { name: "Added residents aged 20–45" }).press("Home");
    await expect(ratios).toContainText(/Old-age dependency ratio\s*56\.8/);
  });
});

for (const { node, key, answer } of [
  { node: "G1", key: "lorenz-v2", answer: /a larger share to both the bottom half and the top tenth/ },
  { node: "G2", key: "power-v2", answer: /The new supply costs more during repayment/ },
  { node: "G3", key: "age-mix-v2", answer: /There are more older adults per 100 people of working age/ },
]) {
  test(node + " checks a new application of the lesson", async ({ page }) => {
    await openLayer(page, node, 3);
    const check = page.locator("[id='" + node + ":" + key + "']");
    await check.getByRole("radio", { name: answer }).check();
    await check.getByRole("button", { name: "Check answer" }).press("Enter");
    await expect(check.getByRole("status")).toContainText("Correct.");
  });
}
