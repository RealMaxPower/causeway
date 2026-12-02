import { expect, test } from "@playwright/test";

test.describe("Continue reading", () => {
  for (const [visited, destination] of [[1, 2], [2, 3], [3, 3]]) {
    test(`Layer ${visited} resumes at Layer ${destination}`, async ({ page }) => {
      await page.goto(`/nodes/A3?l=${visited}`);
      await expect(page.getByRole("button", { name: new RegExp(`L${visited} ·`) }))
        .toHaveAttribute("aria-pressed", "true");
      // Wait for the visit effect before leaving the page.
      await expect.poll(() => page.evaluate(() => {
        const stored = localStorage.getItem("causeway.progress.v1");
        return stored ? JSON.parse(stored).nodes.A3?.layer : null;
      })).toBe(visited);

      await page.goto("/");
      const card = page.getByRole("link", {
        name: new RegExp(`Last seen.*A3.*Layer ${visited}`),
      });
      await expect(card).toHaveAttribute("href", `/nodes/A3?l=${destination}`);
      await card.click();
      await expect(page).toHaveURL(new RegExp(`/nodes/A3\\?l=${destination}$`));
      await expect(page.getByRole("button", { name: new RegExp(`L${destination} ·`) }))
        .toHaveAttribute("aria-pressed", "true");
      if (visited === 3) {
        await page.reload();
        await expect(page.getByRole("heading", { name: "Follow a $500 payment through two banks" })).toBeVisible();
      }
    });
  }
});
