import { describe, expect, it } from "vitest";
import {
  ASSETS,
  REGIMES,
  portfolioReturn,
  regimeFromLevels,
} from "@/components/widgets/regime-assets/model";

describe("regime asset scenarios", () => {
  it("provides finite real return assumptions for all six assets in every scenario", () => {
    expect(ASSETS).toHaveLength(6);
    expect(REGIMES).toHaveLength(4);
    for (const scenario of REGIMES) {
      for (const asset of ASSETS) expect(Number.isFinite(asset.returns[scenario.key])).toBe(true);
    }
  });

  it("preserves the Lab scenario keys and representative levels", () => {
    expect(REGIMES.map(({ key, labInputs }) => [key, labInputs.inflation, labInputs.unemployment])).toEqual([
      ["disinflationary-boom", 1.8, 4],
      ["disinflationary-bust", 1.8, 6.5],
      ["inflationary-boom", 5.5, 4],
      ["stagflation", 5.5, 6.5],
    ]);
    for (const scenario of REGIMES) expect(regimeFromLevels(scenario.labInputs)).toBe(scenario.key);
  });

  it.each([
    [3.29, 4.99, "disinflationary-boom"],
    [3.29, 5, "disinflationary-bust"],
    [3.3, 4.99, "inflationary-boom"],
    [3.3, 5, "stagflation"],
  ])("uses the stated Lab boundaries at inflation %s and unemployment %s", (inflation, unemployment, expected) => {
    expect(regimeFromLevels({ inflation, unemployment })).toBe(expected);
  });

  it("breaks even when the assumed losses and gains offset exactly", () => {
    expect(portfolioReturn("disinflationary-bust", 60)).toBe(0);
  });

  it("uses beginning weights and handles single-asset mixes", () => {
    expect(portfolioReturn("stagflation", 0)).toBe(-10);
    expect(portfolioReturn("stagflation", 40)).toBe(-9.2);
    expect(portfolioReturn("stagflation", 100)).toBe(-8);
  });
});
