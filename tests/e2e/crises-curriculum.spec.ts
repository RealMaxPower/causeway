import { expect, test, type Page } from "@playwright/test";
import { STAGE_NAMES } from "../../components/widgets/crisis-scrubber/data";

async function openLayer(page: Page, node: string, layer: number) {
  await page.goto("/nodes/" + node + "?l=" + layer);
  // Wait for the lesson client to mount before using keyboard controls.
  await page.waitForFunction(({ node, layer }) => {
    const progress = JSON.parse(localStorage.getItem("causeway.progress.v1") ?? "null");
    return progress?.lastNodeId === node && progress.nodes?.[node]?.layer >= layer;
  }, { node, layer });
}

test.describe("Crises working models at 320 pixels", () => {
  test.use({ viewport: { width: 320, height: 780 } });

  test.afterEach(async ({ page }) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test("the same funding shock spreads through shared collateral", async ({ page }) => {
    await openLayer(page, "F1", 2);
    const widget = page.getByRole("region", { name: "Follow a funding shock between two dealers" });
    const stage = widget.getByRole("slider", { name: "Crisis stage" });
    const result = widget.getByRole("status");
    await expect(stage).toHaveAttribute("aria-valuetext", "Stage 1 of 6 · Build-up");
    await stage.press("End");
    await expect(result.getByRole("heading", { name: "Intervention" })).toBeVisible();
    await stage.press("ArrowLeft");
    await expect(result.getByRole("heading", { name: "Contagion" })).toBeVisible();
    await expect(result).toContainText(/New loan limit\s*72 units/);
    await expect(result).toContainText(/Cash needed to repay the rest\s*18 units/);
    await widget.getByRole("radio", { name: "The same kind of bond" }).press("ArrowRight");
    await expect(result).toContainText(/New loan limit\s*90 units/);
    await expect(result).toContainText(/Cash needed to repay the rest\s*0 units/);
  });

  test("the replay uses the same stages with dated evidence across episodes", async ({ page }) => {
    await openLayer(page, "F2", 2);
    const replay = page.getByRole("region", { name: "Replay a crisis" });
    for (const name of STAGE_NAMES) await expect(replay.getByRole("radio", { name, exact: true })).toBeVisible();
    const activeEpisode = replay.getByRole("button", { name: /Global Financial Crisis/ });
    await activeEpisode.press("ArrowRight");
    await expect(replay.getByRole("radio", { name: "Build-up" })).toBeChecked();
    await replay.getByRole("radio", { name: "Panic" }).press("Space");
    const result = replay.getByRole("status");
    await expect(result).toContainText("September–October 2008");
    await expect(result).toContainText("360 basis points");
    await replay.getByRole("radio", { name: "Panic" }).press("ArrowRight");
    await expect(result).toContainText("more than $580 billion");
    await replay.getByRole("button", { name: /U\.K\. gilt stress/ }).press("Enter");
    await expect(replay.getByRole("radio", { name: "Build-up" })).toBeChecked();
    await replay.getByRole("radio", { name: "Intervention" }).press("Space");
    await expect(result).toContainText("September 28–October 14, 2022");
    await expect(result).toContainText("£19.3 billion");
  });

  test("the rate comparison shows the applied cut after the zero floor", async ({ page }) => {
    await openLayer(page, "F2", 2);
    const widget = page.getByRole("region", { name: "Compare 2008 policy rate paths" });
    const cut = widget.getByRole("button", { name: "Cut more in 2008" });
    await cut.press("Enter");
    await expect(cut).toHaveAttribute("aria-pressed", "true");
    await widget.getByText("Read chart data", { exact: true }).press("Enter");
    const row = widget.getByRole("row", { name: /^2008Q4 / });
    await expect(row.getByRole("cell").nth(0)).toHaveText("-0.51");
    await expect(row.getByRole("cell").nth(7)).toHaveText("0.51");
    await expect(row.getByRole("cell").nth(8)).toHaveText("0.00");
  });

  test("the bubble exercise changes funding pressure independently of valuation", async ({ page }) => {
    await openLayer(page, "F3", 2);
    const widget = page.getByRole("region", { name: "Compare bubble risk signals" });
    const result = widget.getByRole("status");
    await widget.getByRole("button", { name: "High valuation alone" }).press("Enter");
    await expect(result).toContainText("Low");
    await widget.getByRole("button", { name: "Mortgage credit boom" }).press("Enter");
    await expect(result).toContainText("Credit pressure");
    await expect(result).toContainText("81.2");
    await widget.getByRole("slider", { name: "Leverage", exact: true }).press("Home");
    await expect(result).toContainText("57.3");
    await expect(result).not.toContainText("Credit pressure");
    await expect(widget.getByRole("slider", { name: "Valuation relative to history" })).toHaveValue("78");
    await widget.getByText("How the index is calculated", { exact: true }).press("Enter");
    await expect(widget.getByText(/Both scales are teaching conventions/)).toBeVisible();
  });

  test("lower income raises the burden and a write-down preserves cash", async ({ page }) => {
    await openLayer(page, "F4", 2);
    const widget = page.getByRole("region", { name: "Compare debt and money left to spend" });
    const result = widget.getByRole("status");
    await widget.getByRole("button", { name: "Income falls" }).press("Enter");
    await expect(result).toContainText(/Principal outstanding\s*130 units/);
    await expect(result).toContainText(/Debt to income\s*162\.5%/);
    await expect(result).toContainText(/Cash after repayment\s*60 units/);
    await widget.getByRole("button", { name: "Principal relief" }).press("Enter");
    await expect(result).toContainText(/Principal outstanding\s*115 units/);
    await expect(result).toContainText(/Cash after repayment\s*90 units/);
    await widget.getByRole("slider", { name: "Price change" }).press("End");
    await expect(result).toContainText(/Spending room at starting prices\s*78\.3 units/);
  });
});

for (const { node, key, answer } of [
  { node: "F1", key: "contagion-v2", answer: /sales reduced the value of shared collateral/ },
  { node: "F2", key: "funding-spread-v2", answer: /Evidence of term funding stress/ },
  { node: "F3", key: "credit-signals-v2", answer: /Check rollover terms and lender exposures/ },
  { node: "F4", key: "repayment-v2", answer: /debt to income rises to 162\.5%/ },
]) {
  test(node + " checks a new application of the lesson", async ({ page }) => {
    await openLayer(page, node, 3);
    const check = page.locator("[id='" + node + ":" + key + "']");
    await check.getByRole("radio", { name: answer }).check();
    await check.getByRole("button", { name: "Check answer" }).press("Enter");
    await expect(check.getByRole("status")).toContainText("Correct.");
  });
}
