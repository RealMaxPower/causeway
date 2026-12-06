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

  test("AI task changes and incoming demand can be compared independently", async ({ page }) => {
    await openLayer(page, "G4", 2);
    const widget = page.getByRole("region", { name: "Change the workflow and the workload" });
    const result = widget.getByRole("status");
    const automate = widget.getByRole("radio", { name: "Automate routine requests" });
    const assist = widget.getByRole("radio", { name: "Help agents draft replies" });
    const steady = widget.getByRole("radio", { name: "Same number of cases" });
    await expect(result).toContainText("People handle exceptions");
    await automate.press("ArrowRight");
    await expect(assist).toBeChecked();
    await expect(steady).toBeChecked();
    await expect(result).toContainText("time spent checking drafts");
    await steady.press("ArrowRight");
    await expect(widget.getByRole("radio", { name: "More cases" })).toBeChecked();
    await expect(assist).toBeChecked();
    await expect(result).toContainText("Staffing depends on incoming demand");
  });

  test("the same payment can leave a different claim and conversion route", async ({ page }) => {
    await openLayer(page, "G5", 2);
    const widget = page.getByRole("region", { name: "Follow one payment in three forms" });
    const result = widget.getByRole("status");
    await expect(result).toContainText("Commercial bank");
    await widget.getByRole("radio", { name: "Bank deposit" }).press("ArrowRight");
    const cbdc = widget.getByRole("radio", { name: "Retail CBDC" });
    await expect(cbdc).toBeChecked();
    await expect(result).toContainText("claim on the central bank");
    await widget.getByRole("radio", { name: "Receive payment" }).press("ArrowRight");
    const convert = widget.getByRole("radio", { name: "Move to a bank account" });
    await expect(convert).toBeChecked();
    await expect(result).toContainText("40-unit bank deposit");
    await cbdc.press("ArrowRight");
    await expect(widget.getByRole("radio", { name: "Reserve-backed stablecoin" })).toBeChecked();
    await expect(convert).toBeChecked();
    await expect(result).toContainText("broker’s quote and fees");
    await expect(result).toContainText("public ledger shows wallet addresses and amounts");
  });

  test("the trade exercise separates changing suppliers, local output, and demand", async ({ page }) => {
    await openLayer(page, "G6", 2);
    const widget = page.getByRole("region", { name: "Compare suppliers, imports, and domestic output" });
    const table = widget.getByRole("table", { name: "Physical units except where shown as a share" });
    const values = (name: string) => table.getByRole("row", { name: new RegExp("^" + name) }).getByRole("cell");
    await expect(values("Total imports")).toHaveText(["100", "100"]);
    await expect(values("Domestic output")).toHaveText(["50", "50"]);
    await widget.getByRole("radio", { name: "Switch suppliers" }).press("ArrowRight");
    await expect(values("Total imports")).toHaveText(["100", "70"]);
    await expect(values("Domestic output")).toHaveText(["50", "80"]);
    await widget.getByRole("radio", { name: "Buy domestically" }).press("ArrowRight");
    await expect(values("Total imports")).toHaveText(["100", "70"]);
    await expect(values("Domestic output")).toHaveText(["50", "50"]);
    await expect(values("Total used at home")).toHaveText(["150", "120"]);
    await widget.getByRole("radio", { name: "Demand falls" }).press("ArrowRight");
    await expect(values("Imports from A")).toHaveText(["60", "66"]);
    await expect(values("A’s share of imports")).toHaveText(["60%", "55%"]);
  });
});

for (const { node, key, answer } of [
  { node: "G1", key: "lorenz-v2", answer: /a larger share to both the bottom half and the top tenth/ },
  { node: "G2", key: "power-v2", answer: /The new supply costs more during repayment/ },
  { node: "G3", key: "age-mix-v2", answer: /There are more older adults per 100 people of working age/ },
  { node: "G4", key: "task-mix-v2", answer: /compare how many orders it completes and the total staff hours/i },
  { node: "G5", key: "pay-path-v2", answer: /a conversion route that credits 40 units to its bank account after fees/ },
  { node: "G6", key: "supply-mix-v2", answer: /Domestic use fell by 20 units, and the mix of foreign suppliers changed/ },
]) {
  test(node + " checks a new application of the lesson", async ({ page }) => {
    await openLayer(page, node, 3);
    const check = page.locator("[id='" + node + ":" + key + "']");
    await check.getByRole("radio", { name: answer }).check();
    await check.getByRole("button", { name: "Check answer" }).press("Enter");
    await expect(check.getByRole("status")).toContainText("Correct.");
  });
}
