import { expect, test, type Page } from "@playwright/test";

async function openLayer(page: Page, node: string, layer: number) {
  await page.goto("/nodes/" + node + "?l=" + layer);
  await expect(page.locator("main h1").first()).toBeVisible();
}

test.describe("Practical decision models on a narrow screen", () => {
  test.use({ viewport: { width: 320, height: 850 } });

  test("H1 keeps net tightening visible when the balance falls", async ({ page }) => {
    await openLayer(page, "H1", 2);
    const widget = page.getByRole("region", { name: "Regime composer" });
    const earlier = widget.getByRole("combobox", { name: "Earlier hypothetical levels" });
    await widget.getByRole("button", { name: "Inflation surge illustration" }).press("Enter");
    await expect(widget.getByText("Single-period scenario; direction unavailable")).toBeVisible();
    await earlier.selectOption({ label: "High inflation and unemployment" });
    await expect(widget.getByText("Earlier 30% · Change -5 percentage points", { exact: true })).toBeVisible();
    await expect(widget.getByText("Banks report net tightening.", { exact: true })).toBeVisible();
    const credit = widget.getByRole("slider", { name: "Credit · SLOOS net % tightening" });
    await credit.press("Home");
    await expect(credit).toHaveValue("-50");
    await expect(widget.getByText("Earlier 30% · Change -80 percentage points", { exact: true })).toBeVisible();
    await expect(widget.getByText("Banks report net easing.", { exact: true })).toBeVisible();
    await earlier.selectOption("");
    await expect(widget.getByText("Single-period scenario; direction unavailable")).toBeVisible();
    await expect(credit).toHaveValue("-50");
  });

  test("H2 varies the stock weight independently of the assumed returns", async ({ page }) => {
    await openLayer(page, "H2", 2);
    const widget = page.getByRole("region", { name: "Compare stock and bond returns under four assumptions" });
    const result = widget.getByRole("status");
    const share = widget.getByRole("slider", { name: "Stock share of the mix" });
    await widget.getByRole("button", { name: "Lower inflation, higher unemployment" }).press("Enter");
    await expect(result).toHaveText("0% real return with 60% stocks and 40% long Treasury bonds.");
    await share.press("Home");
    await expect(result).toHaveText("+12% real return with 0% stocks and 100% long Treasury bonds.");
    await widget.getByRole("button", { name: "Higher inflation, higher unemployment" }).press("Enter");
    await expect(result).toHaveText("-10% real return with 0% stocks and 100% long Treasury bonds.");
    await share.press("End");
    await expect(result).toHaveText("-8% real return with 100% stocks and 0% long Treasury bonds.");
  });

  test("H3 keeps the discount rate out of sale proceeds and clears the loan at payoff", async ({ page }) => {
    await openLayer(page, "H3", 2);
    const widget = page.getByRole("region", { name: "Compare renting and owning over the same period" });
    const wealth = widget.getByRole("status", { name: "Modeled wealth" });
    const mortgage = widget.getByRole("status", { name: "Remaining mortgage comparison" });
    await expect(mortgage).toContainText("$56,578");
    const baseline = (await wealth.textContent())!;
    await widget.getByRole("slider", { name: "Comparison rate at the selected year" }).press("Home");
    await expect(mortgage).toContainText("-$59,353");
    await expect(wealth).toHaveText(baseline);
    await widget.getByRole("slider", { name: "Years held" }).press("End");
    await expect(mortgage).toContainText("The fixed mortgage is paid off. Payment advantage is $0.");
    await widget.getByText("Read chart data", { exact: true }).press("Enter");
    const table = widget.getByRole("table", { name: "Ending wealth by year" });
    await expect(table.getByRole("rowheader", { name: "30", exact: true })).toBeVisible();
    await expect(table.getByRole("row")).toHaveCount(31);
  });

  test("H4 changes the search options without converting more openings into more hires", async ({ page }) => {
    await openLayer(page, "H4", 2);
    const widget = page.getByRole("region", { name: "Compare hiring evidence and search options" });
    const result = widget.getByRole("status");
    await widget.getByRole("combobox", { name: "Target sector" }).selectOption("healthcare");
    await widget.getByRole("radio", { name: "Evidence is missing" }).press("ArrowRight");
    await expect(result).toContainText("completed the same number of hires");
    await expect(result).toContainText("relevant specialty and care setting");
    await widget.getByRole("checkbox", { name: "Adjacent roles use a skill I can demonstrate" }).press("Space");
    await widget.getByRole("checkbox", { name: "Remote work or another area is feasible" }).press("Space");
    await expect(result.getByRole("listitem")).toHaveCount(3);
    await expect(result).toContainText("completed the same number of hires");
  });
});

test("H2 keeps Lab scenario selection and the shared sliders in sync", async ({ page }) => {
  await page.goto("/lab");
  const assets = page.getByRole("region", { name: "Compare stock and bond returns under four assumptions" });
  const composer = page.getByRole("region", { name: "Regime composer" });
  const inflation = composer.getByRole("slider", { name: "Inflation · CPI YoY" });
  const labor = composer.getByRole("slider", { name: "Labor · U-3 unemployment" });
  const higher = assets.getByRole("button", { name: "Higher inflation, higher unemployment" });
  const lower = assets.getByRole("button", { name: "Lower inflation, higher unemployment" });
  await higher.click();
  await expect(inflation).toHaveValue("5.5");
  await expect(labor).toHaveValue("6.5");
  await expect(higher).toHaveAttribute("aria-pressed", "true");
  await assets.getByRole("checkbox", { name: "Follow Lab levels (lock scenario picker)" }).check();
  await expect(lower).toBeDisabled();
  await inflation.press("Home");
  await expect(lower).toHaveAttribute("aria-pressed", "true");
  await expect(higher).toBeDisabled();
});

for (const { node, key, answer } of [
  { node: "H1", key: "level-change-v2", answer: /Banks still report net tightening and the balance fell 15 percentage points/ },
  { node: "H2", key: "portfolio-shock-v2", answer: /Any mix of these two assets has a negative real return/ },
  { node: "H3", key: "housing-payment-v2", answer: /The cash received at sale stays the same/ },
  { node: "H4", key: "hiring-evidence-v2", answer: /Openings rose while actual hires stayed flat/ },
]) {
  test(node + " checks reasoning under the lesson’s assumptions", async ({ page }) => {
    await openLayer(page, node, 3);
    const check = page.locator("[id='" + node + ":" + key + "']");
    await check.getByRole("radio", { name: answer }).check();
    await check.getByRole("button", { name: "Check answer" }).press("Enter");
    await expect(check.getByRole("status")).toContainText("Correct.");
  });
}
