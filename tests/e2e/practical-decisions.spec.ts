import { expect, test, type Page } from "@playwright/test";

async function openLayer(page: Page, node: string, layer: number) {
  await page.goto("/nodes/" + node + "?l=" + layer);
  await expect(page.locator("main h1").first()).toBeVisible();
  await page.waitForFunction(({ node, layer }) => {
    const progress = JSON.parse(localStorage.getItem("causeway.progress.v1") ?? "null");
    return progress?.lastNodeId === node && progress?.nodes?.[node]?.layer >= layer;
  }, { node, layer });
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

  test("H5 includes waiting costs and pays cash at a zero term", async ({ page }) => {
    await openLayer(page, "H5", 2);
    const widget = page.getByRole("region", { name: "Compare purchase offers" });
    const result = widget.getByRole("status");
    await widget.getByRole("button", { name: "Lower rate without rebate" }).press("Enter");
    await expect(result).toContainText("$1,026 less");
    await widget.getByRole("spinbutton", { name: "Extra cost of waiting" }).fill("1200");
    await expect(result).toContainText("$174 more");
    await widget.getByRole("slider", { name: "Loan term" }).press("Home");
    await expect(widget.getByRole("row", { name: /Cash due at purchase/ }).getByRole("cell").last()).toHaveText("$38,800");
    await expect(widget.getByRole("row", { name: /Amount financed/ }).getByRole("cell").last()).toHaveText("$0");
    await widget.getByRole("button", { name: "Save editable terms as reference" }).press("Enter");
    await expect(result).toContainText("same total");
  });

  test("H6 keeps the schedule fixed when the exchange-rate path reverses", async ({ page }) => {
    await openLayer(page, "H6", 2);
    const widget = page.getByRole("region", { name: "Compare when to buy foreign currency" });
    await widget.getByRole("spinbutton", { name: "Whole units needed (EUR)" }).fill("1000");
    const months = widget.getByRole("slider", { name: "Months until you need it" });
    await months.press("Home");
    await months.press("ArrowRight");
    const shape = widget.getByRole("combobox", { name: "Schedule shape" });
    await shape.selectOption("wait");
    const path = widget.getByRole("slider", { name: "Change in foreign units per USD by deadline" });
    const result = widget.getByRole("status", { name: "USD cost across schedules" });
    await path.press("Home");
    await expect(result).toContainText("$1,536.10");
    await expect(widget.getByText("Total EUR 1,000")).toBeVisible();
    await path.press("End");
    await expect(result).toContainText("$827.13");
    await expect(shape).toHaveValue("wait");
    await expect(widget.getByText("Total EUR 1,000")).toBeVisible();
  });

  test("H7 identifies a cash shortfall with a fixed payment under 40% of income", async ({ page }) => {
    await openLayer(page, "H7", 2);
    const widget = page.getByRole("region", { name: "Stress-test a loan" });
    await widget.getByRole("spinbutton", { name: "Other essential monthly bills" }).fill("4000");
    await widget.getByRole("slider", { name: "Rate stress", exact: true }).press("End");
    const income = widget.getByRole("slider", { name: "Income decline" });
    for (let step = 0; step < 4; step++) await income.press("ArrowRight");
    const table = widget.getByRole("table", { name: "Loan stress comparison" });
    await expect(table.getByRole("row", { name: /Monthly principal and interest/ }).getByRole("cell")).toHaveText(["$2,528", "$2,528"]);
    await expect(table.getByRole("row", { name: /Cash after bills/ }).getByRole("cell")).toHaveText(["$1,471.73", "-$128.27"]);
    await expect(widget.getByRole("status")).toContainText("monthly cash shortfall");
  });

  test("H8 compares the unchanged duration with an immediate move along two paths", async ({ page }) => {
    await openLayer(page, "H8", 2);
    const widget = page.getByRole("region", { name: "Compare four bond-duration choices" });
    const table = widget.getByRole("table", { name: "Outcomes over 24 months" });
    const hold = table.getByRole("row", { name: /Keep starting duration/ });
    const now = table.getByRole("row", { name: /Change now/ });
    await expect(hold).toContainText("+13.5%");
    await expect(now).toContainText("+31.5%");
    await widget.getByRole("button", { name: "Yields rise, then hold" }).press("Enter");
    await expect(hold).toContainText("+8.1%");
    await expect(now).toContainText("+4.5%");
    await widget.getByText("Read chart data", { exact: true }).press("Enter");
    await expect(widget.getByRole("columnheader", { name: "Keep starting duration return (%)" })).toBeVisible();
  });

  test("H9 adds losses from other holdings at the starting weight", async ({ page }) => {
    await openLayer(page, "H9", 2);
    const widget = page.getByRole("region", { name: "Test bitcoin exposure in a portfolio" });
    const allocation = widget.getByRole("slider", { name: "Bitcoin allocation" });
    for (let step = 0; step < 6; step++) await allocation.press("ArrowRight");
    const result = widget.getByRole("status", { name: "Portfolio stress result" });
    await expect(result).toContainText("$4,000 (4.0%)");
    const otherLoss = widget.getByRole("slider", { name: "Other holdings loss in the stress scenario" });
    await otherLoss.press("ArrowRight");
    await otherLoss.press("ArrowRight");
    await expect(result).toContainText("$9,500");
    await expect(result).toContainText("$13.5k (13.5%)");
    await allocation.press("Home");
    await expect(result).toContainText("$10.0k (10.0%)");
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

test("the Lab rate updates floating payments and the bitcoin reading independently of portfolio stress", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("causeway.regime.v1", JSON.stringify({
      inflation: 4, fedFunds: 5.5, unemployment: 5, sloos: 0,
    }));
  });
  await page.goto("/lab");
  const composer = page.getByRole("region", { name: "Regime composer" });
  const rate = composer.getByRole("slider", { name: "Money · Fed funds" });
  await expect(rate).toHaveValue("5.5");

  const leverage = page.getByRole("region", { name: "Stress-test a loan" });
  await leverage.getByRole("combobox", { name: "Rate terms" }).selectOption("floating");
  const payments = leverage.getByRole("row", { name: /Monthly principal and interest/ }).getByRole("cell");
  await expect(payments).toHaveText(["$2,528", "$3,076"]);

  const crypto = page.getByRole("region", { name: "Test bitcoin exposure in a portfolio" });
  await expect(crypto.getByText(/tail return -6pp/)).toBeVisible();
  const stress = crypto.getByRole("status", { name: "Portfolio stress result" });
  await expect(stress).toContainText("$1,600 (1.6%)");
  await rate.press("Home");
  await expect(payments).toHaveText(["$2,528", "$2,528"]);
  await expect(crypto.getByText(/tail return \+11pp/)).toBeVisible();
  await expect(stress).toContainText("$1,600 (1.6%)");
});

for (const { node, key, answer } of [
  { node: "H1", key: "level-change-v2", answer: /Banks still report net tightening and the balance fell 15 percentage points/ },
  { node: "H2", key: "portfolio-shock-v2", answer: /Any mix of these two assets has a negative real return/ },
  { node: "H3", key: "housing-payment-v2", answer: /The cash received at sale stays the same/ },
  { node: "H4", key: "hiring-evidence-v2", answer: /Openings rose while actual hires stayed flat/ },
  { node: "H5", key: "wait-cost-v2", answer: /Buying now costs about \$174 less/ },
  { node: "H6", key: "currency-deadline-v2", answer: /The final rate applies to the €500 still needed/ },
  { node: "H7", key: "loan-cash-buffer-v2", answer: /monthly cash shortfall of \$128/ },
  { node: "H8", key: "duration-unchanged-v2", answer: /Keeping duration two has the smaller price loss/ },
  { node: "H9", key: "combined-drawdown-v2", answer: /Bitcoin contributes 4 percentage points and the rest contributes 9\.5/ },
]) {
  test(node + " checks reasoning under the lesson’s assumptions", async ({ page }) => {
    await openLayer(page, node, 3);
    const check = page.locator("[id='" + node + ":" + key + "']");
    await check.getByRole("radio", { name: answer }).check();
    await check.getByRole("button", { name: "Check answer" }).press("Enter");
    await expect(check.getByRole("status")).toContainText("Correct.");
  });
}
