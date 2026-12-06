import { describe, expect, it } from "vitest";
import { DEFAULT_INPUTS, SECTORS, SIGNALS, compareCareerOptions } from "@/components/widgets/career-scorer/model";

describe("career search scenarios", () => {
  it("allows evidence to remain unknown with one feasible search route", () => {
    const result = compareCareerOptions(DEFAULT_INPUTS);
    expect(result.interpretation).toContain("same sector, area, and periods");
    expect(result.routes).toEqual(["Roles in your sector and current search area"]);
  });

  it("distinguishes more openings from flat completed hires", () => {
    const { interpretation } = compareCareerOptions({ ...DEFAULT_INPUTS, signal: "mixed" });
    expect(interpretation).toContain("More positions were open");
    expect(interpretation).toContain("same number of hires");
  });

  it("keeps hiring evidence unchanged when additional search routes become feasible", () => {
    const inputs = { ...DEFAULT_INPUTS, signal: "falling" } as const;
    const original = compareCareerOptions(inputs);
    const adjacent = compareCareerOptions({ ...inputs, adjacentRoles: true });
    const expanded = compareCareerOptions({ ...inputs, adjacentRoles: true, widerArea: true });
    expect(adjacent.routes).toHaveLength(2);
    expect(expanded.routes).toHaveLength(3);
    expect(expanded.interpretation).toBe(original.interpretation);
    expect(expanded.routes[1]).toContain("skill you have verified");
    expect(expanded.routes[2]).toContain("another feasible area");
  });

  it("changes the sector evidence to check with the sector but holds the assumed signal fixed", () => {
    const inputs = { ...DEFAULT_INPUTS, signal: "rising" } as const;
    const tech = compareCareerOptions(inputs);
    const health = compareCareerOptions({ ...inputs, sectorId: "healthcare" });
    expect(health.sector.indicator).toContain("specialty");
    expect(health.sector.indicator).not.toBe(tech.sector.indicator);
    expect(health.interpretation).toBe(tech.interpretation);
  });

  it("gives all four evidence choices distinct interpretations", () => {
    const interpretations = SIGNALS.map(({ id }) => compareCareerOptions({ ...DEFAULT_INPUTS, signal: id }).interpretation);
    expect(new Set(interpretations).size).toBe(4);
    expect(interpretations.every((text) => text.length > 40)).toBe(true);
  });

  it("keeps a usable sector when the supplied ID is unavailable", () => {
    expect(compareCareerOptions({ ...DEFAULT_INPUTS, sectorId: "unknown" }).sector).toBe(SECTORS[0]);
  });
});
