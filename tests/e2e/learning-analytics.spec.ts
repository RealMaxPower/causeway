import { expect, test, type Page } from "@playwright/test";
import { emptyState, PLAYBOOK_AXIS_KEYS, PLAYBOOK_AXES, REASONING_KEYS } from "../../lib/playbook";

interface Packet {
  type: "pageview" | "event";
  url: string;
  name?: string;
  data?: unknown;
  referrer: string;
  header: string | null;
}

/** Local collector uses the SDK's beforeSend contract and captures the real browser Referer. */
async function captureAnalytics(page: Page): Promise<Packet[]> {
  const packets: Packet[] = [];
  await page.route("**/_vercel/insights/script.js", (route) => route.fulfill({
    contentType: "application/javascript",
    body: `(() => {
      let filter = (event) => event;
      const receive = (command, payload) => {
        if (command === "beforeSend") { filter = payload; return; }
        const event = filter({ type: command, url: location.href });
        if (!event) return;
        void fetch("/synthetic-analytics", { method: "POST", body: JSON.stringify({
          ...event, name: payload?.name, data: payload?.data, referrer: document.referrer,
        }) });
      };
      window.va = receive;
      for (const args of window.vaq ?? []) receive(...args);
      receive("pageview");
    })();`,
  }));
  await page.route("**/synthetic-analytics", async (route) => {
    packets.push({ ...route.request().postDataJSON(), header: await route.request().headerValue("referer") });
    await route.fulfill({ status: 204 });
  });
  return packets;
}

test("opening, manipulating and checking remain separate across reloads", async ({ page }) => {
  const packets = await captureAnalytics(page);
  const local = (stage: string) => page.evaluate((key) => localStorage.getItem(`causeway.learning.v1:${key}`), stage);
  await page.goto("/nodes/D1?l=2");
  await expect.poll(() => local("open:lesson:D1")).toBe("1");
  await expect.poll(() => packets.find(({ name }) => name === "model_opened")?.data)
    .toEqual({ node: "D1", surface: "lesson" });
  await page.getByText("Read chart data", { exact: true }).first().click();
  expect(await local("interact:lesson:D1")).toBeNull();
  await page.getByRole("slider").first().press("ArrowRight");
  await expect.poll(() => local("interact:lesson:D1")).toBe("1");
  await expect.poll(() => packets.find(({ name }) => name === "model_interaction")?.data)
    .toEqual({ node: "D1", surface: "lesson" });
  await page.goto("/nodes/A4?l=2");
  await page.getByRole("button", { name: /QE/i }).click();
  await expect.poll(() => local("interact:lesson:A4")).toBe("1");
  await page.goto("/nodes/A1?l=3");
  const wrong = page.getByRole("radio", { name: /Coinage everywhere/i });
  const right = page.getByRole("radio", { name: /The tablet documents credit in that community/i });
  await wrong.check();
  expect(await local("check:A1:evidence-v1")).toBeNull();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect.poll(() => packets.filter(({ name }) => name === "check_attempt").map(({ data }) => data))
    .toEqual([{ node: "A1", assessment: "A1:evidence-v1", correct: false }]);
  await page.reload();
  await expect(page.getByText("First try · review needed")).toBeVisible();
  await right.check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Correct.", { exact: true })).toBeVisible();
  expect(await local("check:A1:evidence-v1")).toBe("review");
  expect(packets.filter(({ name }) => name === "check_attempt")).toHaveLength(1);
});

test("analytics collects bounded milestones while private inputs, state URLs and referrers stay local", async ({ page }) => {
  const note = "Synthetic private writing · cedar notebook";
  const question = "Synthetic private question about a budget";
  const amount = "482713";
  const prior = {
    ...emptyState(), ...Object.fromEntries(PLAYBOOK_AXIS_KEYS.map((axis) => [axis, PLAYBOOK_AXES[axis].options[0].value])),
    reasoning: Object.fromEntries(PLAYBOOK_AXIS_KEYS.map((axis) => [axis, Object.fromEntries(REASONING_KEYS.map((key) => [key, note]))])),
    notes: note,
  };
  prior.reasoning.debt.revisit = "";
  const legacyShare = Buffer.from(JSON.stringify({ notes: note })).toString("base64url");
  const packets = await captureAnalytics(page);
  await page.addInitScript((seed) => {
    if (!localStorage.getItem("causeway.playbook.v1")) localStorage.setItem("causeway.playbook.v1", JSON.stringify(seed));
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => {} } });
  }, prior);
  await page.goto(`/playbook?state=${legacyShare}`);
  await expect(page.getByRole("heading", { name: "Shared playbook preview" })).toBeVisible();
  await expect.poll(() => packets.some(({ type, url }) => type === "pageview" && new URL(url).pathname === "/playbook")).toBe(true);
  await page.getByRole("button", { name: "Keep my playbook" }).click();
  const debt = page.getByRole("group", { name: "Debt structure", exact: true });
  await debt.getByText("Add your reasoning", { exact: true }).click();
  await debt.getByRole("textbox", { name: "Revisit trigger", exact: true }).fill(note);
  await expect.poll(() => packets.some(({ name }) => name === "playbook_completed")).toBe(true);
  await page.getByRole("checkbox", { name: /Include my reasoning and notes/ }).check();
  await page.getByRole("button", { name: "Share link", exact: true }).click();
  const url = new URL(await page.getByRole("textbox", { name: "Share URL" }).inputValue());
  const share = new URLSearchParams(url.hash.slice(1)).get("state")!;
  await expect.poll(() => packets.some(({ name }) => name === "playbook_shared")).toBe(true);
  await page.goto(url.href);
  await expect(page.getByRole("heading", { name: "Shared playbook preview" })).toBeVisible();

  await page.goto("/lab");
  await page.getByRole("spinbutton", { name: "Loan balance" }).fill(amount);
  await expect.poll(() => packets.find(({ name, data }) => name === "model_interaction" &&
    (data as { node?: string })?.node === "H7")?.data).toEqual({ node: "H7", surface: "lab" });
  await page.getByRole("button", { name: "Share current", exact: true }).click();
  await expect.poll(() => packets.some(({ name }) => name === "scenario_shared")).toBe(true);

  await page.route("**/api/tutor", (route) => route.fulfill({ json: { text: "Synthetic tutor response." } }));
  await page.goto("/nodes/H7");
  await page.getByRole("button", { name: "Open tutor", exact: true }).click();
  await page.getByRole("textbox", { name: "Question for the tutor" }).fill(question);
  await page.getByRole("textbox", { name: "Question for the tutor" }).press("Enter");
  await expect.poll(() => packets.find(({ name }) => name === "tutor_ask")?.data).toEqual({ node: "H7" });

  const all = JSON.stringify(packets);
  for (const value of [note, question, amount, share, legacyShare, "#state=", "?state="]) {
    expect(all).not.toContain(value);
  }
  expect(packets.filter(({ name }) => name === "playbook_completed")).toHaveLength(1);
  expect(packets.every(({ url }) => !new URL(url).search && !new URL(url).hash)).toBe(true);
});
