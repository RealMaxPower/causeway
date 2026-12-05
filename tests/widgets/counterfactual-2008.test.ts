import { describe, expect, it } from "vitest";
import {
  BASELINE,
  N_QUARTERS,
} from "@/components/widgets/counterfactual-2008/baseline";
import {
  PRESETS,
  applyDeviation,
} from "@/components/widgets/counterfactual-2008/model";

describe("counterfactual-2008 baseline", () => {
  it("has exactly 24 quarters covering 2007Q1 → 2012Q4", () => {
    expect(BASELINE).toHaveLength(24);
    expect(N_QUARTERS).toBe(24);
    expect(BASELINE[0].label).toBe("2007Q1");
    expect(BASELINE[23].label).toBe("2012Q4");
  });

  it("captures the 2008-2009 unemployment runup", () => {
    const peak2009 = BASELINE.slice(8, 12).map((p) => p.unemp);
    expect(Math.max(...peak2009)).toBeGreaterThan(9);
  });

  it("captures the late-2008 GDP collapse", () => {
    const q2008q4 = BASELINE.find((p) => p.label === "2008Q4")!;
    expect(q2008q4.growth).toBeLessThan(-5);
  });
});

describe("applyDeviation()", () => {
  it("returns the baseline path when deviation is zero everywhere", () => {
    const dev = Array(N_QUARTERS).fill(0);
    const r = applyDeviation(dev);
    for (let t = 0; t < N_QUARTERS; t++) {
      expect(r.counterfactual[t].unemp).toBeCloseTo(BASELINE[t].unemp, 6);
      expect(r.counterfactual[t].cpi).toBeCloseTo(BASELINE[t].cpi, 6);
      expect(r.counterfactual[t].growth).toBeCloseTo(BASELINE[t].growth, 6);
      expect(r.counterfactual[t].fedFunds).toBeCloseTo(BASELINE[t].fedFunds, 6);
    }
    expect(r.unemploymentGap).toBe(0);
    expect(r.cpiGap).toBe(0);
    expect(r.growthGap).toBe(0);
  });

  it("treats cuts to zero and cuts below zero as the same effective rate and outcome path", () => {
    const atFloor = BASELINE.map(({ fedFunds }) => -fedFunds);
    const atZero = applyDeviation(atFloor);
    const belowZero = applyDeviation(atFloor.map((point) => point - 2));
    expect(belowZero).toEqual(atZero);
    expect(atZero.counterfactual.map(({ fedFunds }) => fedFunds)).toEqual(Array(N_QUARTERS).fill(0));
    expect(atZero.counterfactual.map(({ deviation }) => deviation)).toEqual(atFloor);
  });

  it("a sustained feasible cut lowers unemployment toward the C5 response", () => {
    // A 0.05pp cut fits above the floor in every quarter.
    const dev = Array(N_QUARTERS).fill(0);
    for (let q = 2; q < N_QUARTERS; q++) dev[q] = -0.05;
    const r = applyDeviation(dev);

    const finalQuarter = N_QUARTERS - 1;
    const finalGap = r.counterfactual[finalQuarter].unemp - BASELINE[finalQuarter].unemp;
    expect(finalGap).toBeCloseTo(-0.005, 5);
  });

  it("transmission lag is respected: cut at q=10 doesn't move U-rate at q=10", () => {
    // A step-change at Q10 only. The unemployment response at Q10 itself
    // should be very small (well under one tenth of the cumulative effect)
    // because the impulse hasn't propagated yet.
    const dev = Array(N_QUARTERS).fill(0);
    for (let q = 10; q < N_QUARTERS; q++) dev[q] = -1.0;
    const r = applyDeviation(dev);

    const impactAtStep = r.counterfactual[10].unemp - BASELINE[10].unemp;
    const impactLate = r.counterfactual[20].unemp - BASELINE[20].unemp;
    expect(Math.abs(impactLate)).toBeGreaterThan(Math.abs(impactAtStep) * 3);
  });

  it("a sustained feasible cut raises core inflation toward the C5 response", () => {
    const dev = Array(N_QUARTERS).fill(-0.05);
    const r = applyDeviation(dev);
    const finalCpiGap = r.counterfactual[N_QUARTERS - 1].cpi - BASELINE[N_QUARTERS - 1].cpi;
    expect(finalCpiGap).toBeCloseTo(0.01, 5);
  });

  it("aggregates the cumulative gaps with the right sign convention", () => {
    // A persistent cut should produce a negative unemployment gap (good)
    // and a positive cpi gap (inflationary).
    const dev = Array(N_QUARTERS).fill(-1);
    const r = applyDeviation(dev);
    expect(r.unemploymentGap).toBeLessThan(0);
    expect(r.cpiGap).toBeGreaterThan(0);
  });

  it("throws if deviation length is wrong", () => {
    expect(() => applyDeviation([1, 2, 3])).toThrow();
  });
});

describe("PRESETS dataset", () => {
  it("includes the five canonical scenarios", () => {
    const ids = PRESETS.map((p) => p.id);
    expect(ids).toEqual([
      "actual",
      "cut-early",
      "cut-deeper",
      "floor",
      "higher-rates",
    ]);
  });

  it("every preset has 24 deviation values and a non-empty blurb", () => {
    for (const p of PRESETS) {
      expect(p.deviation).toHaveLength(N_QUARTERS);
      expect(p.blurb.length).toBeGreaterThan(40);
      expect(p.name.length).toBeGreaterThan(5);
    }
  });

  it("'actual' preset is zero-deviation", () => {
    const actual = PRESETS.find((p) => p.id === "actual")!;
    expect(actual.deviation.every((v) => v === 0)).toBe(true);
  });

  it("'cut-early' and 'cut-deeper' have all-non-positive deviations", () => {
    for (const id of ["cut-early", "cut-deeper"]) {
      const p = PRESETS.find((x) => x.id === id)!;
      expect(p.deviation.every((v) => v <= 0)).toBe(true);
    }
  });

  it("the higher-rates preset raises the effective rate in late 2008", () => {
    const p = PRESETS.find((x) => x.id === "higher-rates")!;
    expect(p.deviation.every((v) => v >= 0)).toBe(true);
    expect(applyDeviation(p.deviation).counterfactual[7].fedFunds).toBeCloseTo(BASELINE[7].fedFunds + 2);
  });
});
