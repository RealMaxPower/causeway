import { describe, expect, it } from "vitest";
import { compute as energyCosts, DEFAULT_INPUTS as energyDefaults } from "@/components/widgets/energy-transition/model";
import { compute as ageProfile, DEFAULT_INPUTS as ageDefaults } from "@/components/widgets/demographics/model";

describe("energy transition accounting", () => {
  it("spreads the full investment evenly at a zero financing rate", () => {
    expect(energyCosts({ ...energyDefaults, financingRate: 0 })).toEqual({
      existing: 75,
      financingPerMWh: 35,
      duringRepayment: 60,
      afterRepayment: 25,
    });
  });

  it("raises the cost during repayment when financing gets more expensive", () => {
    const base = energyCosts(energyDefaults);
    const higherRate = energyCosts({ ...energyDefaults, financingRate: 10 });
    expect(base.duringRepayment).toBeCloseTo(86.03, 2);
    expect(higherRate.duringRepayment).toBeGreaterThan(base.duringRepayment);
    expect(higherRate.afterRepayment).toBe(base.afterRepayment);
    expect(higherRate.existing).toBe(base.existing);
  });

  it("allows delivery costs to keep new supply more expensive after repayment", () => {
    const result = energyCosts({ ...energyDefaults, deliveryCost: 70 });
    expect(result.afterRepayment).toBe(85);
    expect(result.afterRepayment).toBeGreaterThan(result.existing);
  });
});

describe("age profile ratios", () => {
  it("uses the same age boundaries in the chart and age ratios", () => {
    const result = ageProfile(ageDefaults);
    expect(result.bands.find(band => band.label === "10–14")?.group).toBe("young");
    expect(result.bands.find(band => band.label === "15–19")?.group).toBe("working");
    expect(result.bands.find(band => band.label === "60–64")?.group).toBe("working");
    expect(result.bands.find(band => band.label === "65–69")?.group).toBe("older");
    const older = result.bands.filter(band => band.group === "older").reduce((total, band) => total + band.share, 0);
    const working = result.bands.filter(band => band.group === "working").reduce((total, band) => total + band.share, 0);
    expect(result.oldAgeDependency).toBeCloseTo(100 * older / working, 10);
  });

  it("applies added residents to working ages and keeps the older headcount fixed", () => {
    const initial = ageProfile({ ...ageDefaults, tfr: 1.3 });
    const changed = ageProfile({ ...ageDefaults, tfr: 1.3, addedAdults: 4 });
    expect(changed.oldAgeDependency).toBeCloseTo(100 * initial.olderShare / (initial.workShare + 4), 10);
    expect(changed.supportRatio).toBeGreaterThan(initial.supportRatio);
  });

  it("keeps age shares and ratios finite at the control limits", () => {
    for (const tfr of [1, 4]) {
      for (const halfSurvivalAge of [60, 90]) {
        for (const addedAdults of [0, 6]) {
          const profile = ageProfile({ tfr, halfSurvivalAge, addedAdults });
          expect(profile.bands.reduce((total, band) => total + band.share, 0)).toBeCloseTo(100, 10);
          expect(Math.max(...profile.bands.map(band => band.share))).toBeLessThan(50);
          expect(Number.isFinite(profile.supportRatio)).toBe(true);
        }
      }
    }
  });
});
