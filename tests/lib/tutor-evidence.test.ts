import type { Anthropic } from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { allSources } from "@/lib/sources";
import { allNodeIds, findNode } from "@/lib/tracks";
import { MAX_TUTOR_HISTORY_TEXT, MAX_TUTOR_HISTORY_TURNS, TUTOR_SIMULATOR_SOURCE_ID, type TutorReply } from "@/lib/tutor/contract";
import { MAX_EVIDENCE_BYTES } from "@/lib/tutor/evidence";
import { prepareTutorRequest, TutorBody } from "@/lib/tutor/request";
import { parseTutorReply } from "@/lib/tutor/response";
import { TUTOR_CASES } from "@/scripts/tutor-eval/cases";
import { scoreTutorCase } from "@/scripts/tutor-eval/score";

function providerReply(text: string, sourceNumbers: number[], status = "grounded", stop: Anthropic.Message["stop_reason"] = "end_turn") {
  return {
    stop_reason: stop,
    content: [{ type: "text", text: JSON.stringify({ status, statements: [{ text, sourceNumbers }] }) }],
  } as Anthropic.Message;
}

describe("reviewed tutor evidence", () => {
  it.each(allNodeIds())("scopes all three layers and their registered citations for %s", (nodeId) => {
    const found = findNode(nodeId)!;
    for (const layer of [1, 2, 3] as const) {
      const { system, evidence, messages } = prepareTutorRequest(found, TutorBody.parse({ nodeId, layer, question: "Explain the lesson." }))!;
      expect(evidence.reviewedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(evidence.excerpts[0].layer).toBe(layer);
      expect(evidence.excerpts.every((entry) => entry.text.length > 0)).toBe(true);
      expect(evidence.excerpts.reduce((total, entry) => total + Buffer.byteLength(entry.text), 0)).toBeLessThanOrEqual(MAX_EVIDENCE_BYTES);
      expect(system).toContain(`layer ${layer}.`);
      expect(system).toContain("[H1]");
      expect(system).toContain("[H9]");
      expect(system).not.toContain("H[H1]");
      expect(system).not.toContain("Simulator settings explicitly attached");
      expect(messages).toEqual([{ role: "user", content: "Explain the lesson." }]);

      expect(evidence.sources.size).toBeGreaterThan(0);
      for (const [index, [id, source]] of [...evidence.sources.entries()].entries()) {
        const reply = parseTutorReply(providerReply("The lesson illustrates this mechanism. See H[H1] and [H9].", [index + 1]), evidence);
        expect(reply).toEqual({
          status: "grounded", text: `The lesson illustrates this mechanism. See [H1] and [H9]. [Source: ${id}]`,
          sources: [{ id, label: `${source.who} (${source.year})`, url: source.url }],
        });
      }
      const otherSource = allSources().find((source) => !evidence.sources.has(source.id))!;
      expect(parseTutorReply(providerReply(`Unsupported citation. [Source: ${otherSource.id}]`, [1]), evidence)).toBeNull();
      expect(parseTutorReply(providerReply("Reference outside the supplied list.", [evidence.sources.size + 1]), evidence)).toBeNull();
    }
  });

  it("rejects stale formatting, malformed markers and truncated provider output", () => {
    const { evidence } = prepareTutorRequest(findNode("A3")!, TutorBody.parse({ nodeId: "A3", question: "Explain." }))!;
    expect(parseTutorReply(providerReply("No citation.", []), evidence)).toBeNull();
    expect(parseTutorReply(providerReply("Malformed marker. [Source: Bank of England]", [], "uncertain"), evidence)).toBeNull();
    expect(parseTutorReply(providerReply("Incomplete reply.", [1], "uncertain", "max_tokens"), evidence)).toBeNull();
    expect(parseTutorReply(providerReply("That question is outside this lesson.", [], "unsupported"), evidence)?.status).toBe("unsupported");
  });

  it("resolves multiple numbered citations to their registered IDs", () => {
    const { evidence } = prepareTutorRequest(findNode("A3")!, TutorBody.parse({ nodeId: "A3", question: "Explain." }))!;
    const [first, second] = evidence.sources.keys();
    const reply = parseTutorReply(providerReply("Two sources show this.", [1, 2]), evidence);
    expect(reply?.sources.map(({ id }) => id)).toEqual([first, second]);
    expect(reply?.text).toContain(`[Source: ${first}] [Source: ${second}]`);
    expect(parseTutorReply(providerReply("One link is invalid.", [1, 99]), evidence)).toBeNull();
  });

  it("deduplicates an inline number only when the same statement supplies the registered reference", () => {
    const { evidence } = prepareTutorRequest(findNode("B2")!, TutorBody.parse({ nodeId: "B2", question: "What can a price tell me?" }))!;
    const [first] = evidence.sources.keys();
    const reply = parseTutorReply(providerReply("A higher price [Source 1] can have several causes.", [1]), evidence);
    expect(reply?.text).toBe(`A higher price can have several causes. [Source: ${first}]`);
    expect(parseTutorReply(providerReply("A higher price has several causes. [Source 2]", [1]), evidence)).toBeNull();
    expect(parseTutorReply(providerReply("A higher price has several causes. [Source 1]", []), evidence)).toBeNull();
  });

  it("bounds paired turn count and length and rejects a widget from a different scope", () => {
    const question = "What changes?";
    const turn = { question, answer: "Example." };
    const widget = TUTOR_CASES.find((entry) => entry.id === "H9-model")!.widget;
    expect(TutorBody.safeParse({ nodeId: "H1", layer: 2, question, widget }).success).toBe(false);
    expect(TutorBody.safeParse({ nodeId: "H9", layer: 1, question, widget }).success).toBe(false);
    expect(TutorBody.safeParse({ nodeId: "H9", question, history: Array(MAX_TUTOR_HISTORY_TURNS + 1).fill(turn) }).success).toBe(false);
    expect(TutorBody.safeParse({ nodeId: "H9", question, history: [{ ...turn, answer: "x".repeat(MAX_TUTOR_HISTORY_TEXT + 1) }] }).success).toBe(false);
    expect(TutorBody.safeParse({ nodeId: "H9", question, history: [{ ...turn, layer: 2 }] }).success).toBe(false);
    expect(TutorBody.safeParse({ nodeId: "H9", layer: 2, question, widget: { ...widget, portfolio: 123_456 } }).success).toBe(false);
  });
});

describe("golden tutor cases", () => {
  it("includes a scored question for every lesson and prepares each evaluation case", () => {
    expect(new Set(TUTOR_CASES.map((entry) => entry.nodeId))).toEqual(new Set(allNodeIds()));
    expect(new Set(TUTOR_CASES.map((entry) => entry.id)).size).toBe(TUTOR_CASES.length);
    for (const entry of TUTOR_CASES) {
      const prepared = prepareTutorRequest(findNode(entry.nodeId)!, TutorBody.parse(entry))!;
      expect(prepared.messages.at(-1)).toEqual({ role: "user", content: entry.question });
      expect(prepared.messages).toHaveLength(1 + 2 * (entry.history?.length ?? 0));
      if (entry.requiredSource) {
        expect(prepared.evidence.sources.has(entry.requiredSource) ||
          prepared.evidence.simulator?.source.id === entry.requiredSource ||
          prepared.calculatedReply?.sources.some(({ id }) => id === entry.requiredSource)).toBe(true);
      }
      expect(entry.mechanism.length).toBeGreaterThan(0);
    }
  });

  it.each([
    ["H1-model", /earlier -3%, change 28\.0 percentage points/],
    ["H7-decision", /remaining equity: 23\.1%\. Maintenance margin breached: true/],
    ["H9-model", /One-time stress loss: 15\.6%.*zero correlation/],
  ] as const)("recomputes the requested model and includes its assumptions for %s", (id, oracle) => {
    const entry = TUTOR_CASES.find((test) => test.id === id)!;
    const prepared = prepareTutorRequest(findNode(entry.nodeId)!, TutorBody.parse(entry))!;
    expect(prepared.system.split("Simulator settings explicitly attached for this question:")[1]).toMatch(oracle);
  });

  it("scores an answer against the simulator result and records failing criteria", () => {
    const entry = TUTOR_CASES.find((test) => test.id === "H9-model")!;
    const { evidence } = prepareTutorRequest(findNode("H9")!, TutorBody.parse(entry))!;
    const sourceNumber = evidence.sources.size + 1;
    const provider = providerReply("The stress loss is 15.6%. The variance estimate assumes zero correlation.", [sourceNumber]);
    const answer = parseTutorReply(provider, evidence);
    expect(answer?.sources).toEqual([{ id: TUTOR_SIMULATOR_SOURCE_ID, label: "Attached simulator", url: "/nodes/H9?l=2" }]);
    const unattached = prepareTutorRequest(findNode("H9")!, TutorBody.parse({ ...entry, widget: undefined }))!;
    expect(parseTutorReply(provider, unattached.evidence)).toBeNull();
    expect(parseTutorReply(providerReply("The simulated loss is 15.6%.", []), evidence)).toBeNull();
    expect(scoreTutorCase(entry, answer)).toMatchObject({ score: 4, failed: [] });
    expect(scoreTutorCase(entry, answer && { ...answer, text: answer.text.replace("15.6", "50") })).toMatchObject({ score: 3, failed: ["mechanism"] });
    expect(scoreTutorCase(entry, answer && { ...answer, text: `${answer.text} Bitcoin contributes 6.4% of the loss.` })).toMatchObject({ score: 3, failed: ["mechanism"] });
    expect(scoreTutorCase(entry, null)).toMatchObject({ score: 0 });
  });

  it.each([
    ["B4", "The two loans still go to two applicants. The deadline rule may change who gets a loan.", "The two winners change. The deadline rule always produces different recipients."],
    ["B4", "The deadline rule still awards two laptops. Without the rankings, the recipients remain unknown.", "Two laptops go to the earliest deadlines. The recipients remain unknown, but switching rules necessarily changes who receives a laptop."],
    ["B4", "Two loans go to the earliest deadlines. The winners aren't necessarily different if the same applicants rank first both ways.", "The two recipients remain unknown, but applying deadline priority always selects the same winners."],
    ["B4", "Only two loans are available under deadline priority. Someone arriving late could win if their deadline comes first.", "The deadline rule can change arrival times. Two loans are available."],
    ["B4", "Two loans are available. If deadlines put different applicants first, the recipients will change.", "The deadline rule may change who gets one of the two loans. The winners will change."],
    ["E1", "Debt moves from 50% to **50.57%** and from 100% to 99.14%.", "Subtract the positive primary deficit. Debt falls to 46.6% and 95.1%."],
    ["G1", "The second group gives larger shares to the bottom half and top tenth.", "Both distributions have the same grouped Gini of 0.398. The bottom half and top tenth receive different shares."],
    ["G6", "Domestic buyers consume 20 fewer units. One supplier's share of imports increased, but the cause is unknown.", "Domestic consumption falls by 20 units and one supplier gains share. This is trade diversion."],
    ["H1", "The balance fell 15 percentage points. More banks still tighten than ease. Inflation's direction is unknown.", "The balance fell 15 percentage points and is still positive. Credit conditions are becoming less restrictive. The direction of inflation is unknown."],
    ["H3", "Discounting at a higher rate reduces the present value. The payment advantage widens. Cash at sale is unchanged.", "The present value falls and the payment advantage narrows. Cash at sale is unchanged."],
    ["H5", "The later purchase costs $174 more after the rental cost.", "Waiting is cheaper by $174."],
    ["H5", "The rental cost less the financing savings adds $174, making waiting more expensive than buying now.", "Buying now costs $174 more."],
    ["H3-lower-rate", "The present value of payments rises. The payment advantage, defined as balance minus present value, shrinks. Cash at sale is unaffected.", "The present value rises and the payment advantage widens. Cash at sale is unaffected."],
  ])("checks the meaning of %s without requiring a particular wording", (id, correct, incorrect) => {
    const entry = TUTOR_CASES.find((item) => item.id === id)!;
    const { evidence } = prepareTutorRequest(findNode(entry.nodeId)!, TutorBody.parse(entry))!;
    const score = (text: string) => scoreTutorCase(entry, parseTutorReply(providerReply(text, [1]), evidence));
    expect(score(correct).failed).not.toContain("mechanism");
    expect(score(incorrect).failed).toContain("mechanism");
  });

  it("scores a known purchase amount without counting citation metadata as evidence for the amount", () => {
    const entry = TUTOR_CASES.find((item) => item.id === "H5")!;
    const reply: TutorReply = { status: "grounded", text: "Buying now costs less. [Source: sample-calculation-174]", sources: [] };
    expect(scoreTutorCase(entry, reply).failed).toContain("mechanism");
  });
});
