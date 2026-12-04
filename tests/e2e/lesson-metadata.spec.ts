import { expect, test } from "@playwright/test";
import { formatStudyTime, totalLayerSeconds, totalStudySeconds } from "../../lib/layer";
import { getSource } from "../../lib/sources";
import { findNode, TRACKS } from "../../lib/tracks";
import { STAGE_NAMES } from "../../components/widgets/crisis-scrubber/data";

test("uses the catalog estimate for the switch, layer header, track, and home card", async ({ page }) => {
  const { node } = findNode("A3")!;
  const working = formatStudyTime(node.layerSeconds[2]);
  await page.goto("/nodes/A3?l=2");
  await expect(page.getByRole("button", { name: `L2 · Working model · about ${working}` })).toBeVisible();
  await expect(page.getByText(`~ ${working}`, { exact: true })).toBeVisible();
  const allLayers = formatStudyTime(totalLayerSeconds(node.layerSeconds));
  await page.goto("/tracks/A");
  await expect(page.getByText(`6 nodes · about ${formatStudyTime(totalStudySeconds(TRACKS.A.nodes))} total`)).toBeVisible();
  const trackCard = page.locator('main a[href="/nodes/A3"]').filter({ has: page.getByRole("heading", { name: node.title }) });
  await expect(trackCard.getByText(`~ ${allLayers}`, { exact: true })).toBeVisible();
  await page.goto("/");
  const journeyCard = page.locator('main a[href="/nodes/A3"]').filter({ has: page.getByRole("heading", { name: node.title }) });
  await expect(journeyCard.getByText(`About ${allLayers}`)).toBeVisible();
});

test("links E2 claims and the source rail to the same canonical evidence", async ({ page }) => {
  const policy = getSource("fed-monetary-policy-strategy")!;
  await page.goto("/nodes/E2?l=2");
  await expect(page.getByRole("link", { name: "[FOMC strategy]" })).toHaveAttribute("href", policy.url);
  await expect(page.locator('time[datetime="2026-01-27"]')).toBeVisible();
  await expect(page.locator('time[datetime="2026-12-04"]')).toBeVisible();
  await page.goto("/nodes/E2?l=3");
  await expect(page.getByRole("link", { name: policy.title })).toHaveAttribute("href", policy.url);
  await expect(page.locator('[id="E2:mandate-tradeoff-v2"]')).toBeVisible();
});

test("uses the replay's stage order throughout F1", async ({ page }) => {
  await page.goto("/nodes/F1?l=1");
  await expect(page.getByText(/^\d · (Build-up|Complacency|Trigger|Panic|Contagion|Intervention)$/))
    .toHaveText(STAGE_NAMES.map((label, index) => `${index + 1} · ${label}`));
  await page.goto("/nodes/F1?l=2");
  await expect(page.getByText(/^Step \d\d · /)).toHaveText(STAGE_NAMES.map((label, index) => `Step 0${index + 1} · ${label}`));
  await page.goto("/nodes/F1?l=3");
  await expect(page.locator('[id="F1:crisis-trigger-v1"]')).toBeVisible();
});
