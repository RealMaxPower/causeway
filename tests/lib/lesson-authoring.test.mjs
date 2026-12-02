import { describe, expect, it, vi } from "vitest";
import { validateLesson } from "../../scripts/check-internal-links.mjs";
import { checkSource } from "../../scripts/check-sources.mjs";
import { assessmentId, learningPayload } from "../../lib/learning.ts";

const check = `<Check question="Which case follows?" options={[
  { label: "First", correct: true, explain: "The cost rises." },
  { label: "Second", explain: "Demand is unchanged." },
]} />`;
const lesson = `export const meta = { prereq: "A2", relatedNodes: ["A2"], reviewedOn: "2026-01-27" };

export const L1Body = <L1 title="Pocket">Intro</L1>;

export const L2Body = <L2 title="Model"><Cite id="policy" asOf="2026-01-27" /></L2>;

export const L3Body = <L3 title="Evidence"><Sources ids={["policy"]} />${check}</L3>;
`;
const scope = { id: "A3", nodeIds: new Set(["A2", "A3"]), sourceIds: new Set(["policy"]) };

describe("lesson authoring checks", () => {
  it("accepts the documented lesson shape", () => {
    expect(validateLesson(lesson, scope)).toEqual([]);
  });

  it("requires the correct layer export and catalog timing", () => {
    const changed = lesson.replace("L1Body", "WrongBody").replace('<L2 title=', '<L2 time="90 sec" title=');
    const messages = validateLesson(changed, scope).map((issue) => issue.message);
    expect(messages).toEqual(expect.arrayContaining([expect.stringMatching(/L1Body/), expect.stringMatching(/catalog/)]));
  });

  it("checks prerequisites, references, and calendar dates", () => {
    const changed = lesson.replace('prereq: "A2"', 'prereq: "A3"')
      .replace('relatedNodes: ["A2"]', 'relatedNodes: ["Z9"]')
      .replace('id="policy"', 'id="missing"').replace('asOf="2026-01-27"', 'asOf="2026-02-30"');
    const messages = validateLesson(changed, scope).map((issue) => issue.message);
    expect(messages).toEqual(expect.arrayContaining([
      expect.stringMatching(/meta.prereq/), expect.stringMatching(/meta.relatedNodes/),
      expect.stringMatching(/unknown source/), expect.stringMatching(/valid ISO date/),
    ]));
  });

  it("rejects duplicate default IDs and ambiguous or dynamic correct options", () => {
    expect(validateLesson(lesson.replace(check, check + check), scope)).toEqual([
      expect.objectContaining({ message: expect.stringMatching(/unique, versioned/) }),
    ]);
    for (const options of [
      check.replace('label: "Second",', 'label: "Second", correct: true,'),
      check.replace('correct: true', 'correct: 1'),
      check.replace('correct: true', 'correct: true, ...future'),
    ]) {
      expect(validateLesson(lesson.replace(check, options), scope)).toEqual([
        expect.objectContaining({ message: expect.stringMatching(/exactly one correct/) }),
      ]);
    }
  });
});

describe("source requests", () => {
  const source = { id: "fixture", url: "https://example.org/evidence" };

  it("tries one GET when HEAD returns 405 and releases the body", async () => {
    const cancelled = vi.fn();
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValueOnce(new Response(new ReadableStream({ cancel: cancelled })));
    const result = await checkSource(source, { fetchImpl });
    expect(result).toMatchObject({ ok: true, status: 200 });
    expect(fetchImpl.mock.calls.map(([, options]) => options.method)).toEqual(["HEAD", "GET"]);
    expect(cancelled).toHaveBeenCalledOnce();
  });

  it("attempts GET once when both requests fail at the transport layer", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("Fixture connection failure"));
    expect(await checkSource(source, { fetchImpl })).toMatchObject({ ok: false, status: 0 });
    expect(fetchImpl.mock.calls.map(([, options]) => options.method)).toEqual(["HEAD", "GET"]);
  });

  it("treats a GET deadline as a failed check, including on allowlisted hosts", async () => {
    const fetchImpl = vi.fn((_, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    const result = await checkSource({ ...source, url: "https://www.bis.org/fixture" }, { fetchImpl, timeoutMs: 10 });
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/GET timed out/) });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe("learning data", () => {
  it("versions stable keys and emits only declared fields", () => {
    expect(assessmentId("A3")).toBe("A3:check-v1");
    expect(assessmentId("A3", "scenario-v2")).toBe("A3:scenario-v2");
    expect(learningPayload({ name: "check_attempt", node: "A3", assessmentKey: "scenario-v2", correct: false,
      notes: "fixture notes", question: "fixture answer" })).toEqual({ node: "A3", assessment: "A3:scenario-v2", correct: false });
    expect(learningPayload({ name: "layer_change", node: "A3", layer: 3, query: "fixture" })).toEqual({ node: "A3", layer: 3 });
    expect(learningPayload({ name: "layer_change", node: "/nodes/A3?fixture", layer: 3 })).toBeNull();
    expect(learningPayload({ name: "check_attempt", node: "A3", assessmentKey: "free form", correct: true })).toBeNull();
  });
});
