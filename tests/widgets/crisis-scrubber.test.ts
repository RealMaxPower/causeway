import { describe, expect, it } from "vitest";
import { EPISODES, STAGE_NAMES } from "@/components/widgets/crisis-scrubber/data";
import { STAGES } from "@/components/widgets/crisis-funding/model";

describe("crisis-scrubber data", () => {
  it("shares the same six-stage sequence in the replay and funding exercise", () => {
    expect(STAGE_NAMES).toEqual(["Build-up", "Complacency", "Trigger", "Panic", "Contagion", "Intervention"]);
    expect(STAGES).toHaveLength(STAGE_NAMES.length);
  });

  it("includes the four canonical episodes", () => {
    const names = EPISODES.map((e) => e.name);
    expect(names.some((n) => n.includes("2008"))).toBe(true);
    expect(names.some((n) => n.includes("1997"))).toBe(true);
    expect(names.some((n) => n.includes("1929"))).toBe(true);
    expect(names.some((n) => n.includes("2022"))).toBe(true);
  });

  it("every episode has six stages, all fields non-empty", () => {
    for (const ep of EPISODES) {
      expect(ep.stages).toHaveLength(6);
      for (const s of ep.stages) {
        expect(s.window.length).toBeGreaterThan(2);
        expect(s.visible.length).toBeGreaterThan(20);
        expect(s.underneath.length).toBeGreaterThan(20);
        expect(s.evidence.length).toBeGreaterThan(20);
      }
    }
  });

  it("distinguishes the date of the stock crash from the later banking panics", () => {
    const depression = EPISODES.find((episode) => episode.name.startsWith("1929"))!;
    expect(depression.stages[2].window).toBe("October 1929");
    expect(depression.stages[3].window).toBe("1930–1931");
  });
});
