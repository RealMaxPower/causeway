import { expect, it } from "vitest";
import { compute as buildGdp, DEFAULT_INPUTS, PRESETS } from "@/components/widgets/gdp-builder/model";
import { INDICATORS, phaseAt, TAU, valueAt } from "@/components/widgets/phase-clock/model";
import { compute as readUnemployment } from "@/components/widgets/unemployment-rate/model";

it("subtracts a trade deficit and keeps the comparison assumptions out of GDP", () => {
  const baseline = buildGdp(DEFAULT_INPUTS);
  const unpaidWork = buildGdp({ ...DEFAULT_INPUTS, household: 11 });
  expect(baseline.spending).toBeCloseTo(29.7);
  expect(baseline.headline).toBeCloseTo(28.8);
  expect(unpaidWork.headline).toBe(baseline.headline);
  expect(unpaidWork.adjusted - baseline.adjusted).toBeCloseTo(5);
});

it("shows higher output and a lower adjusted total in the rebuilding example", () => {
  const baseline = buildGdp(DEFAULT_INPUTS);
  const rebuilding = buildGdp(PRESETS.find(preset => preset.id === "disaster")!.inputs);
  expect(rebuilding.headline).toBeCloseTo(31.1);
  expect(rebuilding.headline).toBeGreaterThan(baseline.headline);
  expect(rebuilding.adjusted).toBeLessThan(baseline.adjusted);
});

it("turns building permits before production at the end of the expansion", () => {
  const permits = INDICATORS.find(indicator => indicator.id === "buildPerms")!;
  const production = INDICATORS.find(indicator => indicator.id === "ip")!;
  const buildingPeak = 5 * Math.PI / 4;
  const activityPeak = 3 * Math.PI / 2;
  expect(valueAt(permits, buildingPeak)).toBeCloseTo(118);
  expect(valueAt(permits, activityPeak)).toBeLessThan(valueAt(permits, buildingPeak));
  expect(valueAt(production, buildingPeak)).toBeLessThan(valueAt(production, activityPeak));
  expect(valueAt(production, activityPeak)).toBeCloseTo(105.5);
  expect(phaseAt(activityPeak).name).toBe("Contraction");
});

it("lets unemployment rise while production recovers from the trough", () => {
  const unemployment = INDICATORS.find(indicator => indicator.id === "unemp")!;
  const production = INDICATORS.find(indicator => indicator.id === "ip")!;
  expect(valueAt(unemployment, Math.PI / 4)).toBeGreaterThan(valueAt(unemployment, 0));
  expect(valueAt(production, Math.PI / 4)).toBeGreaterThan(valueAt(production, 0));
  expect(valueAt(production, TAU)).toBe(valueAt(production, 0));
});

it("separates a falling unemployment rate from rising employment", () => {
  const start = readUnemployment("baseline");
  const hired = readUnemployment("hired");
  const stopped = readUnemployment("exit");
  expect(start).toMatchObject({ employed: 90, unemployed: 10, laborForce: 100, unemploymentRate: 10 });
  expect(hired).toMatchObject({ employed: 95, unemployed: 5, laborForce: 100, unemploymentRate: 5 });
  expect(stopped).toMatchObject({ employed: 90, unemployed: 5, laborForce: 95, outside: 25 });
  expect(stopped.unemploymentRate).toBeCloseTo(5.26);
  expect(stopped.participationRate).toBeLessThan(start.participationRate);
  expect([start.population, hired.population, stopped.population]).toEqual([120, 120, 120]);
});
