import { expect, test } from "@playwright/test";
import { getSource } from "../../lib/sources";
import { TUTOR_SIMULATOR_SOURCE_ID, type TutorTurn, type TutorWidgetContext } from "../../lib/tutor/contract";

interface TutorPayload {
  nodeId: string;
  layer: number;
  question: string;
  history: TutorTurn[];
  widget?: TutorWidgetContext;
}

test("opens registered citations and starts a fresh conversation on a linked lesson", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const requests: TutorPayload[] = [];
  const source = getSource("boe-money-creation-2014")!;
  await page.route("**/api/tutor", async (route) => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ json: {
      status: "uncertain",
      text: `This sample has limited evidence. **[Source: ${source.id}]** See H[H1] and [H9]. [Other](https://example.test/other)`,
      sources: [{ id: source.id, label: "Bank of England (2014)", url: source.url }],
    } });
  });
  await page.goto("/nodes/A3?l=3");
  const panel = page.getByRole("dialog", { name: "Causeway tutor" });
  const conversation = panel.getByRole("log");
  const question = panel.getByRole("textbox", { name: "Question for the tutor" });
  await page.getByRole("button", { name: "Open tutor" }).click();
  await question.fill("What does this lesson support?");
  await question.press("Enter");
  await expect(conversation.getByText("Uncertain", { exact: true })).toBeVisible();
  const citation = conversation.getByRole("link", { name: "Bank of England (2014)" });
  await expect(citation).toHaveAttribute("href", source.url);
  await expect(citation).toHaveAttribute("rel", "noopener noreferrer");
  await expect(conversation.getByRole("link", { name: "Other" })).toHaveCount(0);
  await expect(conversation.getByRole("link", { name: "H1", exact: true })).toHaveAttribute("href", "/nodes/H1");
  await expect(conversation).not.toContainText("H[H1]");
  await conversation.getByRole("link", { name: "H9", exact: true }).click();
  await expect(page).toHaveURL(/\/nodes\/H9$/);
  await expect(panel).toHaveCount(0);
  await page.getByRole("button", { name: "Open tutor" }).click();
  await expect(conversation).not.toContainText("limited evidence");
  await question.fill("What does a stress test show?");
  await question.press("Enter");
  await expect.poll(() => requests.at(-1)).toMatchObject({ nodeId: "H9", layer: 1, history: [] });
});

test("requires an attachment action and shares bounded history without saved notes or balances", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const requests: TutorPayload[] = [];
  const privateNote = "Synthetic decision note kept in this browser";
  const balance = "345678";
  await page.addInitScript((note) => localStorage.setItem("causeway.playbook.v1", JSON.stringify({ notes: note })), privateNote);
  await page.route("**/api/tutor", async (route) => {
    const payload: TutorPayload = route.request().postDataJSON();
    requests.push(payload);
    if (payload.widget?.kind === "crypto") {
      await route.fulfill({ json: {
        text: `Reply ${requests.length}. [Source: ${TUTOR_SIMULATOR_SOURCE_ID}]`,
        status: "grounded",
        sources: [{ id: TUTOR_SIMULATOR_SOURCE_ID, label: "Attached simulator", url: "/nodes/H9?l=2" }],
      } });
      return;
    }
    await route.fulfill({ json: { text: `Reply ${requests.length}.`, status: "unsupported", sources: [] } });
  });
  await page.goto("/nodes/H9?l=2");
  await page.getByRole("spinbutton", { name: "Total portfolio" }).fill(balance);
  await page.getByRole("slider", { name: /Bitcoin allocation/ }).press("End");
  const panel = page.getByRole("dialog", { name: "Causeway tutor" });
  const question = panel.getByRole("textbox", { name: "Question for the tutor" });
  const close = panel.getByRole("button", { name: "Close tutor" });
  await page.getByRole("button", { name: "Open tutor" }).click();
  await question.fill("How does the example work?");
  await question.press("Enter");
  await expect(panel.getByText("Reply 1.", { exact: true })).toBeVisible();
  expect(requests[0]).toMatchObject({ nodeId: "H9", layer: 2, history: [] });
  expect(requests[0]).not.toHaveProperty("widget");
  await close.click();

  const attach = page.getByRole("button", { name: "Ask the tutor about this model" });
  await attach.click();
  const attachment = panel.getByText(/Attached: allocation, returns, volatility and loss percentages/);
  await expect(attachment).toBeVisible();
  expect(requests).toHaveLength(1);
  await close.click();
  await expect(attach).toBeFocused();
  await attach.click();
  await panel.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(panel.getByRole("link", { name: "Attached simulator", exact: true })).toHaveAttribute("href", "/nodes/H9?l=2");
  expect(requests[1].widget).toMatchObject({ kind: "crypto", inputs: { allocationPct: 25 } });
  expect(requests[1].history).toEqual([{ question: requests[0].question, answer: "Reply 1." }]);
  await expect(attachment).toHaveCount(0);

  for (const [number, text] of [[3, "Compare that with the other case."], [4, "What assumptions matter?"]] as const) {
    await question.fill(text);
    await question.press("Enter");
    await expect(panel.getByText(`Reply ${number}.`, { exact: true })).toBeVisible();
    expect(requests[number - 1]).not.toHaveProperty("widget");
  }
  expect(requests[3].history.map(({ question }) => question)).toEqual([requests[1].question, requests[2].question]);
  expect(JSON.stringify(requests)).not.toContain(privateNote);
  expect(JSON.stringify(requests)).not.toContain(balance);
});
