import { expect, test } from "@playwright/test";

test("compares the evidence with the keyboard at a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/nodes/A1?l=2");
  const comparison = page.getByRole("region", { name: "Compare the evidence" });
  const loan = comparison.getByRole("radio", { name: "Silver loan tablet" });
  const swap = comparison.getByRole("radio", { name: "Direct swap" });
  const coin = comparison.getByRole("radio", { name: "Early electrum coins" });
  await expect(loan).toBeChecked();
  await loan.focus();
  await loan.press("ArrowRight");
  await expect(swap).toBeChecked();
  await expect(comparison.getByText("Hypothetical exchange")).toBeVisible();
  await swap.press("ArrowRight");
  await expect(coin).toBeChecked();
  await expect(comparison.getByText("Samos, late seventh century BCE")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("the inflation tracker shows a falling-price scenario", async ({ page }) => {
  await page.goto("/nodes/A5?l=2");
  const inflation = page.getByRole("slider", { name: "Annual inflation" });
  await expect(inflation).toHaveValue("2");
  await page.getByRole("button", { name: /Falling prices/ }).click();
  await expect(inflation).toHaveValue("-2");
  await expect(page.getByText("The same cash retains or gains buying power at this rate.")).toBeVisible();
});

test("the maximum dollar-pressure scenario stays inside the chart", async ({ page }) => {
  await page.goto("/nodes/A6?l=2");
  const growth = page.getByRole("slider", { name: "US growth differential" });
  const stress = page.getByRole("slider", { name: "Global financial stress" });
  await growth.press("End");
  await stress.press("End");
  await expect(growth).toHaveValue("3");
  await expect(stress).toHaveValue("10");
  const chart = page.getByRole("img", { name: /Illustrative dollar pressure score/ });
  const markerY = Number(await chart.locator("circle").getAttribute("cy"));
  expect(markerY).toBeGreaterThan(0);
  expect(markerY).toBeLessThan(280);
  await expect(page.getByText("Both channels", { exact: true })).toBeVisible();
});
