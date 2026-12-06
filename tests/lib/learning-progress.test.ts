import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assessmentId, DEFAULT_ASSESSMENT_KEY, learningPayload } from "@/lib/learning";
import { firstAttempt, recordFirstAttempt, recordModelInteraction, recordModelOpen } from "@/lib/learning-progress";
import { allNodeIds } from "@/lib/tracks";
import { sanitiseAnalyticsEvent } from "@/lib/analytics-url";

const records = new Map<string, string>();

beforeEach(() => {
  records.clear();
  vi.stubGlobal("window", {
    localStorage: { getItem: (key: string) => records.get(key) ?? null, setItem: (key: string, value: string) => records.set(key, value) },
    dispatchEvent: vi.fn(),
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("learning progress", () => {
  it("remembers the first attempt for every authored node and scopes it to the assessment version", () => {
    const nodes = allNodeIds();
    expect(nodes).toHaveLength(44);
    for (const node of nodes) {
      const id = assessmentId(node);
      expect(firstAttempt(id)).toBeNull();
      expect(recordFirstAttempt(node, DEFAULT_ASSESSMENT_KEY, false)).toBe(true);
      expect(recordFirstAttempt(node, DEFAULT_ASSESSMENT_KEY, true)).toBe(false);
      expect(firstAttempt(id)).toBe(false);
      expect(firstAttempt(assessmentId(node, "check-v2"))).toBeNull();
    }
    expect(records.size).toBe(nodes.length);
  });

  it("records opening and using a model independently for each surface", () => {
    expect(recordModelOpen("H7", "lesson")).toBe(true);
    expect(recordModelOpen("H7", "lesson")).toBe(false);
    expect(recordModelInteraction("H7", "lesson")).toBe(true);
    expect(recordModelInteraction("H7", "lesson")).toBe(false);
    expect(recordModelInteraction("H7", "lab")).toBe(true);
    expect(records.size).toBe(3);
    expect(recordModelInteraction("H99", "lesson")).toBe(false);
    expect(recordFirstAttempt("H7", "unknown", false)).toBe(false);
  });

  it("limits model and comprehension payloads to bounded IDs and outcomes", () => {
    expect(learningPayload({ name: "check_attempt", node: "H7", assessmentKey: DEFAULT_ASSESSMENT_KEY, correct: false }))
      .toEqual({ node: "H7", assessment: "H7:check-v1", correct: false });
    expect(learningPayload({ name: "model_interaction", node: "H7", surface: "lab" })).toEqual({ node: "H7", surface: "lab" });
    expect(learningPayload({ name: "model_interaction", node: "unregistered", surface: "lab" })).toBeNull();
  });
});

describe("analytics URL filtering", () => {
  const origin = "https://causeway.example";

  it("keeps the canonical path and drops query and fragment values from views and events", () => {
    for (const type of ["pageview", "event"] as const) {
      expect(sanitiseAnalyticsEvent({ type, url: `${origin}/playbook?state=synthetic#state=synthetic-fragment` }, origin, ""))
        .toEqual({ type, url: `${origin}/playbook` });
    }
  });

  it("drops events with unregistered paths or detailed referrers", () => {
    const event = { type: "event", url: "/lab" } as const;
    expect(sanitiseAnalyticsEvent(event, origin, `${origin}/playbook?state=synthetic`)).toBeNull();
    expect(sanitiseAnalyticsEvent({ ...event, url: "/nodes/H99" }, origin, "")).toBeNull();
    expect(sanitiseAnalyticsEvent(event, origin, "https://referrer.example/")).toEqual({ type: "event", url: `${origin}/lab` });
  });
});
