import { expect, it } from "vitest";
import { classify, DEFAULT_DRIVERS, PRESETS } from "@/components/widgets/inflation-quadrant/model";

it("can give equal scores to demand and supply pressures", () => {
  const demand = classify(PRESETS.find(preset => preset.name === "Demand surge")!);
  const supply = classify(PRESETS.find(preset => preset.name === "Supply disruption")!);
  expect(demand).toMatchObject({ score: 30, origin: "Demand-led", xPct: 80 });
  expect(supply).toMatchObject({ score: 30, origin: "Supply-led", xPct: 20 });
  expect(demand.interpretation).not.toBe(supply.interpretation);
});

it("changes expectations without relabeling a supply disruption as a fiscal problem", () => {
  const input = PRESETS.find(preset => preset.name === "Supply disruption")!;
  const stable = classify(input);
  const rising = classify({ ...input, expectations: 80 });
  expect(rising.origin).toBe(stable.origin);
  expect(rising.xPct).toBe(stable.xPct);
  expect(rising).toMatchObject({ yPct: 80, expectationsLabel: "Rising expectations" });
  expect(rising.interpretation).toContain("spread into future price and wage decisions");
});

it("keeps rising expectations separate from increased private spending", () => {
  const before = classify({ demand: 70, supply: 30, expectations: 80, fiscal: 0 });
  const after = classify({ demand: 90, supply: 30, expectations: 80, fiscal: 0 });
  expect(after).toMatchObject({ origin: "Demand-led", yPct: before.yPct, expectationsLabel: "Rising expectations" });
  expect(after.xPct).toBeGreaterThan(before.xPct);
  expect(after.interpretation).toContain("reinforce one another");
});

it("includes public spending support on the demand side without moving the expectation input", () => {
  const input = { demand: 20, supply: 50, expectations: 20, fiscal: 0 };
  const before = classify(input);
  const after = classify({ ...input, fiscal: 70 });
  expect(before.origin).toBe("Supply-led");
  expect(after.origin).toBe("Demand-led");
  expect(after.yPct).toBe(before.yPct);
  expect(after.points.fiscal).toBe(17.5);
});

it("places equal or absent origin pressures in the middle", () => {
  expect(classify(DEFAULT_DRIVERS)).toMatchObject({ xPct: 50, origin: "Demand and supply pressures tied" });
  expect(classify({ demand: 0, supply: 0, expectations: 0, fiscal: 0 })).toMatchObject({ score: 0, xPct: 50, yPct: 0 });
});

it("uses the full input range for the unitless pressure score", () => {
  const hot = classify({ demand: 100, supply: 100, expectations: 100, fiscal: 100 });
  expect(hot.score).toBe(100);
  expect(Object.values(hot.points)).toEqual([25, 25, 25, 25]);
});
