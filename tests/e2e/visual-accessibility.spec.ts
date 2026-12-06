import { expect, test, type Locator, type Page } from "@playwright/test";

const loan = (page: Page) => page.getByRole("img", { name: /^Bank loans and deposits:/ });
const geometry = (image: Locator) => image.locator("rect").evaluateAll((rectangles) =>
  rectangles.map((rect) => ({ y: rect.getAttribute("y"), height: rect.getAttribute("height") })),
);

async function openLoan(page: Page, reducedMotion: "reduce" | "no-preference") {
  await page.emulateMedia({ reducedMotion });
  await page.clock.install({ time: new Date("2030-01-01T00:00:00Z") });
  await page.goto("/nodes/A3?l=1");
  await expect(loan(page)).toBeVisible();
  await page.clock.pauseAt(new Date("2030-01-01T00:01:00Z"));
}

test("reduced motion keeps the loan illustration still with a complete text explanation", async ({ page }) => {
  await openLoan(page, "reduce");
  await expect(page.getByText("Reduced motion · still illustration", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play animation", exact: true })).toBeDisabled();
  await expect(loan(page)).toHaveAccessibleDescription(/Issuing a \$500 loan adds \$500.*\$500.*Repaying the loan removes both\. Reserves stay unchanged/);
  const before = await geometry(loan(page));
  expect(before.map((rect) => rect.height)).toEqual(["80", "60", "100", "60"]);
  await page.clock.runFor(3600);
  expect(await geometry(loan(page))).toEqual(before);
});

test("a live reduced-motion preference change stops the JavaScript animation", async ({ page }) => {
  await openLoan(page, "no-preference");
  await expect(page.getByRole("button", { name: "Pause animation", exact: true })).toBeEnabled();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.getByText("Reduced motion · still illustration", { exact: true })).toBeVisible();
  const before = await geometry(loan(page));
  await page.clock.runFor(3600);
  expect(await geometry(loan(page))).toEqual(before);
  await expect(loan(page)).toHaveAccessibleName("Bank loans and deposits: Money supply has grown by $500");
});

test("the loan animation can be paused and resumed using the keyboard", async ({ page }) => {
  await openLoan(page, "no-preference");
  const pause = page.getByRole("button", { name: "Pause animation", exact: true });
  await pause.focus();
  await pause.press("Space");
  const play = page.getByRole("button", { name: "Play animation", exact: true });
  await expect(play).toBeFocused();
  const before = await geometry(loan(page));
  await page.clock.runFor(1800);
  expect(await geometry(loan(page))).toEqual(before);
  await play.press("Space");
  await expect(pause).toBeFocused();
  await page.clock.runFor(2300);
  expect(await geometry(loan(page))).not.toEqual(before);
});

test("the crisis timeline is named and keyboard changes expose the corresponding chart values", async ({ page }) => {
  await page.goto("/nodes/D4?l=2");
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem("causeway.progress.v1") ?? "null")?.lastNodeId === "D4",
  );
  const timeline = page.getByRole("slider", { name: "Simulation period", exact: true });
  const data = page.getByText("Read chart data", { exact: true });
  await data.focus();
  await data.press("Enter");
  const table = page.getByRole("table", { name: /Plotted values through period/ });
  await expect(table.getByRole("row")).toHaveCount(13);
  await timeline.press("Home");
  await expect(timeline).toHaveAttribute("aria-valuetext", "Period 1 of 12");
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table.getByRole("row").nth(1).locator("th, td")).toHaveText(["1", "19.2", "1.08", "101.2", "30.0"]);
  await timeline.press("ArrowRight");
  await expect(timeline).toHaveAttribute("aria-valuetext", "Period 2 of 12");
  await expect(table.getByRole("row")).toHaveCount(3);
  await timeline.press("End");
  await expect(table.getByRole("row")).toHaveCount(13);
  await page.getByRole("button", { name: "Steady inflows", exact: true }).click();
  await expect(table.getByRole("row").nth(1).locator("th, td")).toHaveText(["1", "18.0", "1.07", "101.1", "30.0"]);
});

test("crisis chart text remains reachable at 320px without overflowing the page", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/nodes/D4?l=2");
  await expect(page.getByRole("img", { name: "Net funding flow by period", exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Currency value, output, and reserves by period on separate scales", exact: true })).toBeVisible();
  await page.getByText("Read chart data", { exact: true }).click();
  const region = page.getByRole("region", { name: "Plotted values through period 12", exact: true });
  await region.focus();
  await expect(region).toBeFocused();
  await expect(page.getByRole("table", { name: "Plotted values through period 12", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("Lorenz data exposes every decile and updates after keyboard preset selection", async ({ page }) => {
  await page.goto("/nodes/G1?l=2");
  const disclosure = page.getByText("Read chart data", { exact: true });
  await disclosure.focus();
  await disclosure.press("Enter");
  const table = page.getByRole("table", { name: /Decile income shares and Lorenz curves/ });
  await expect(table.getByRole("row")).toHaveCount(12);
  await expect(table.getByRole("row", { name: /^D1 / }).locator("th, td")).toHaveText(["D1", "10", "2", "2", "3", "3"]);
  await expect(table.getByRole("row", { name: /^D10 / }).locator("th, td")).toHaveText(["D10", "100", "27", "100", "35", "100"]);
  const topTenth = page.getByRole("button", { name: "Top tenth gets more", exact: true });
  await topTenth.press("Enter");
  await expect(table).toHaveAccessibleName("Decile income shares and Lorenz curves · Top tenth gets more");
  await expect(table.getByRole("row", { name: /^D1 / }).locator("th, td")).toHaveText(["D1", "10", "3", "3"]);
});

test("duration chart data includes month zero and all 24 months and follows portfolio inputs", async ({ page }) => {
  await page.goto("/nodes/H8?l=2");
  const table = page.getByRole("table", { name: "Monthly bond-yield changes and additive strategy returns", exact: true });
  await expect(table).toHaveCount(0);
  const disclosure = page.getByText("Read chart data", { exact: true });
  await disclosure.focus();
  await disclosure.press("Enter");
  await expect(table.getByRole("row")).toHaveCount(26);
  await expect(table.getByRole("row").nth(1).locator("th, td")).toHaveText(["0", "0.00", "0.00", "0.00", "0.00", "0.00"]);
  const finalMonth = table.getByRole("row", { name: /^24 / });
  await expect(finalMonth.getByRole("cell").nth(0)).toHaveText("-2.25");
  await expect(finalMonth.getByRole("cell").nth(1)).toHaveText("31.50");
  await expect(finalMonth.getByRole("cell").last()).toHaveText("13.50");
  await page.getByRole("spinbutton", { name: "Target duration (y)", exact: true }).fill("0");
  await expect(finalMonth.getByRole("cell").nth(1)).toHaveText("9.00");
  await expect(finalMonth.getByRole("cell").last()).toHaveText("13.50");
});

test("counterfactual chart data exposes quarterly deviations and both series", async ({ page }) => {
  await page.goto("/nodes/F2?l=2");
  const disclosure = page.getByText("Read chart data", { exact: true });
  await disclosure.focus();
  await disclosure.press("Enter");
  const table = page.getByRole("table", { name: /Quarterly policy deviation and chart values/ });
  await expect(table.getByRole("row")).toHaveCount(25);
  const thirdQuarter = table.getByRole("row", { name: /^2007Q3 / });
  await expect(thirdQuarter.locator("th, td")).toHaveText(["2007Q3", "0.00", "4.70", "4.70", "2.10", "2.10", "2.30", "2.30", "5.07", "5.07"]);
  const earlier = page.getByRole("button", { name: "Ease earlier in 2007", exact: true });
  await earlier.focus();
  await earlier.press("Enter");
  await expect(thirdQuarter.getByRole("cell").nth(0)).toHaveText("-1.50");
  await expect(thirdQuarter.getByRole("cell").nth(1)).toHaveText("4.70");
  await expect(thirdQuarter.getByRole("cell").nth(5)).toHaveText("2.30");
  await expect(thirdQuarter.getByRole("cell").nth(6)).not.toHaveText("2.30");
  await expect(thirdQuarter.getByRole("cell").nth(8)).toHaveText("3.57");
});

test("overflowing chart data responds to the first arrow key without intercepting modifiers or descendants", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/nodes/H8?l=2");
  const disclosure = page.getByText("Read chart data", { exact: true });
  await disclosure.focus();
  await disclosure.press("Enter");
  const region = page.getByRole("region", { name: "Monthly bond-yield changes and additive strategy returns", exact: true });
  await region.focus();
  await expect(region).toBeFocused();
  expect(await region.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeGreaterThan(40);
  await region.press("ArrowRight");
  expect(await region.evaluate((element) => element.scrollLeft)).toBe(40);
  await region.press("ArrowLeft");
  expect(await region.evaluate((element) => element.scrollLeft)).toBe(0);

  const unhandledModifiers = await region.evaluate((element) =>
    ["altKey", "ctrlKey", "metaKey", "shiftKey"].map((modifier) => element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true, [modifier]: true }),
    )),
  );
  expect(unhandledModifiers).toEqual([true, true, true, true]);
  const descendantUnhandled = await region.getByRole("cell").first().evaluate((element) => {
    element.tabIndex = 0;
    element.focus();
    return element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
  });
  expect(descendantUnhandled).toBe(true);
  expect(await region.evaluate((element) => element.scrollLeft)).toBe(0);
});
