import { describe, expect, it } from "vitest";
import {
  DEFAULT_COSTS,
  PRESETS,
  formatMoney,
  simulateH3,
  type ScenarioInputs,
} from "@/components/widgets/rent-vs-own/model";

const baseline: ScenarioInputs = {
  ...DEFAULT_COSTS,
  price: 500,
  dp: 20,
  mortRate: 6.5,
  mktRate: 6.5,
  rent: 2400,
  hpiGrow: 3.0,
  rentGrow: 3.5,
  mktRet: 7.0,
  years: 15,
};

describe("rent-vs-own model", () => {
  describe("simulateH3", () => {
    it("returns a path with one entry per year", () => {
      const sim = simulateH3(baseline);
      expect(sim.path).toHaveLength(baseline.years);
    });

    it("loan principal = price - down payment", () => {
      const sim = simulateH3(baseline);
      expect(sim.loanK).toBe(baseline.price * 1000 * (1 - baseline.dp / 100));
      expect(sim.dpK).toBe(baseline.price * 1000 * (baseline.dp / 100));
    });

    it("loan balance is fully paid off after 30 years", () => {
      const sim = simulateH3({ ...baseline, years: 30, mktRate: 9 });
      expect(sim.path[29].loanBal).toBe(0);
      expect(sim.remainingMonths).toBe(0);
      expect(sim.mortgagePaymentAdvantage).toBe(0);
    });

    it("handles an interest-free loan and leaves no mortgage outflow after maturity", () => {
      const sim = simulateH3({ ...baseline, mortRate: 0, mktRate: 0, years: 31,
        carryCostPct: 0, rentGrow: 0, mktRet: 0 });
      expect(sim.monthlyPmt).toBeCloseTo(400_000 / 360);
      expect(sim.path[14].loanBal).toBeCloseTo(200_000);
      expect(sim.path[30].loanBal).toBe(0);
      expect(sim.path[30].ownInvest - sim.path[29].ownInvest).toBeCloseTo(28_800);
    });

    it("home value compounds at hpiGrow", () => {
      const sim = simulateH3(baseline);
      const expected =
        baseline.price * 1000 * Math.pow(1 + baseline.hpiGrow / 100, baseline.years);
      expect(sim.path[baseline.years - 1].homeVal).toBeCloseTo(expected, 0);
    });

    it("gives owning higher modeled wealth at 25 years under the baseline assumptions", () => {
      const sim = simulateH3({ ...baseline, years: 25 });
      const final = sim.path[sim.path.length - 1];
      expect(final.ownNet).toBeGreaterThan(final.rentNet);
    });

    it("gives renting higher modeled wealth at three years under the baseline assumptions", () => {
      const sim = simulateH3({ ...baseline, years: 3 });
      const final = sim.path[sim.path.length - 1];
      expect(final.rentNet).toBeGreaterThan(final.ownNet);
    });

    it("discounts the remaining payments at the comparison rate for the same term", () => {
      const sim = simulateH3({ ...baseline, mortRate: 3.0, mktRate: 7.0 });
      expect(sim.mortgagePaymentAdvantage).toBeCloseTo(56_578.44, 2);
      expect(sim.remainingMonths).toBe(180);
    });

    it("reports zero payment advantage when both rates are equal", () => {
      const sim = simulateH3({ ...baseline, mortRate: 6.5, mktRate: 6.5 });
      expect(sim.mortgagePaymentAdvantage).toBe(0);
    });

    it("keeps the rent and own paths fixed when the comparison rate changes", () => {
      const low = simulateH3({ ...baseline, mktRate: 0 });
      const high = simulateH3({ ...baseline, mktRate: 8 });
      expect(low.mortgagePaymentAdvantage).toBeLessThan(0);
      expect(high.mortgagePaymentAdvantage).toBeGreaterThan(0);
      expect(low.monthlyPmt).toBe(high.monthlyPmt);
      expect(low.path).toEqual(high.path);
    });

    it("invests the buyer's closing costs on the rent path", () => {
      const without = simulateH3({ ...baseline, buyCostPct: 0 }).path.at(-1)!;
      const withCosts = simulateH3({ ...baseline, buyCostPct: 2 }).path.at(-1)!;
      expect(withCosts.rentNet - without.rentNet).toBeCloseTo(10_000 * 1.07 ** baseline.years);
      expect(withCosts.ownNet).toBe(without.ownNet);
    });

    it("applies selling costs to the price at sale and annual owner costs to the purchase price", () => {
      const sim = simulateH3(baseline);
      const final = sim.path.at(-1)!;
      expect(final.saleCost).toBeCloseTo(final.homeVal * 0.06);
      expect(sim.annualCarryCost).toBeCloseTo(13_000);
      expect(final.ownNet).toEqual(final.homeVal - final.loanBal - final.saleCost + final.ownInvest);
    });
  });

  describe("PRESETS", () => {
    it("provides five named scenarios", () => {
      expect(PRESETS).toHaveLength(5);
      const names = PRESETS.map((p) => p.name);
      expect(names).toEqual(
        expect.arrayContaining([
          "Locked in at 3%",
          "Buying at 7%",
          "Higher home price",
          "Short stay (4 years)",
          "Long stay (25 years)",
        ]),
      );
    });

    it("Locked in at 3% preset produces a positive payment advantage", () => {
      const p = PRESETS.find((p) => p.name === "Locked in at 3%")!;
      const sim = simulateH3(p);
      expect(sim.mortgagePaymentAdvantage).toBeGreaterThan(0);
    });

    it("changes only the horizon when comparing the short and long stay presets", () => {
      const [{ name: shortName, note: shortNote, years: shortYears, ...short }, { name: longName, note: longNote, years: longYears, ...long }] = PRESETS.slice(-2);
      expect(shortName).toContain("Short stay");
      expect(longName).toContain("Long stay");
      expect(shortNote).not.toBe(longNote);
      expect(shortYears).toBe(4);
      expect(longYears).toBe(25);
      expect(long).toEqual(short);
    });
  });

  describe("formatMoney", () => {
    it("formats millions with M suffix", () => {
      expect(formatMoney(2_500_000)).toBe("$2.50M");
    });

    it("formats thousands with k suffix", () => {
      expect(formatMoney(150_000)).toBe("$150k");
    });

    it("formats small values as integers", () => {
      expect(formatMoney(450)).toBe("$450");
    });

    it("handles negatives", () => {
      expect(formatMoney(-1_500_000)).toBe("−$1.50M");
      expect(formatMoney(-50_000)).toBe("−$50k");
    });
  });
});
