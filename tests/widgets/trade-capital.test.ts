import { describe, expect, it } from "vitest";
import { compute as comparative, DEFAULT_INPUTS, PRESETS as tradePresets } from "@/components/widgets/comparative-advantage/model";
import { compute as finance, SCENARIOS as financeCases } from "@/components/widgets/trade-finance/model";
import { simulate, PRESETS as fundingPresets, STARTING_RATE } from "@/components/widgets/sudden-stop/model";
import { compute as incidence, DUTY, SCENARIOS as tariffCases } from "@/components/widgets/tariff-incidence/model";

describe("comparative advantage", () => {
  it("uses relative costs when Home produces more of both goods", () => {
    const result = comparative(DEFAULT_INPUTS);
    expect(result.home.chipCost).toBe(0.75);
    expect(result.foreign.chipCost).toBe(2);
    expect([result.home.caGood, result.foreign.caGood]).toEqual(["chips", "grain"]);
  });

  it("shows the matching frontier for the country that trades at its own cost", () => {
    const low = comparative({ ...DEFAULT_INPUTS, split: 0 });
    const high = comparative({ ...DEFAULT_INPUTS, split: 1 });
    expect(low.home.trade).toEqual(low.home.ppf);
    expect(high.foreign.trade).toEqual([...high.foreign.ppf].reverse());
    expect(low.read.verdict).toContain("Home trades at its own opportunity cost");
    expect(high.read.verdict).toContain("Foreign trades at its own opportunity cost");
  });

  it("reports no specialization when opportunity costs match", () => {
    const result = comparative(tradePresets[2].inputs);
    expect(result.home.chipCost).toBe(result.foreign.chipCost);
    expect(result.hasCA).toBe(false);
    expect([result.home.caGood, result.foreign.caGood]).toEqual([null, null]);
  });

  it("explains the lopsided preset despite Home's higher absolute output", () => {
    expect(comparative(tradePresets[3].inputs).read.verdict).toContain("Foreign gets a price farther");
  });
});

describe("trade finance", () => {
  it("pays the exporter in full and leaves the importer owing the bank when funded", () => {
    expect(finance(financeCases[0])).toEqual({ shortfall: 0, ships: true, exporterReceives: 100000, owedToBank: 70000, owedToExporter: 0 });
  });

  it("leaves no payment or debt on the unshipped order when funding is withdrawn", () => {
    expect(finance(financeCases[1])).toEqual({ shortfall: 70000, ships: false, exporterReceives: 0, owedToBank: 0, owedToExporter: 0 });
  });

  it("lets the order ship on partial payment and puts the remaining debt on the exporter invoice", () => {
    expect(finance(financeCases[2])).toEqual({ shortfall: 0, ships: true, exporterReceives: 30000, owedToBank: 0, owedToExporter: 70000 });
  });
});

describe("sudden-stop comparison", () => {
  it("uses the same funding path under both responses and spends reserves to cushion the currency", () => {
    const path = fundingPresets[0].sentimentPath;
    const float = simulate(path, false, STARTING_RATE);
    const defense = simulate(path, true, STARTING_RATE);
    expect(defense.map((period) => period.flow)).toEqual(float.map((period) => period.flow));
    expect(float[7].flow).toBeLessThan(0);
    expect(defense[7].fx).toBeGreaterThan(float[7].fx);
    expect(defense[7].reserves).toBeLessThan(float[7].reserves);
    expect(defense[7].rate).toBeGreaterThan(float[7].rate);
  });

  it("keeps all offered scenarios within the plotted ranges", () => {
    for (const { sentimentPath } of fundingPresets) {
      expect(sentimentPath).toHaveLength(12);
      for (const defend of [false, true]) {
        for (const period of simulate(sentimentPath, defend, STARTING_RATE)) {
          expect(Math.abs(period.flow)).toBeLessThanOrEqual(60);
          expect(period.fx).toBeGreaterThanOrEqual(0.25);
          expect(period.fx).toBeLessThanOrEqual(2);
          expect(period.gdp).toBeGreaterThanOrEqual(80);
          expect(period.gdp).toBeLessThanOrEqual(115);
          expect(period.reserves).toBeGreaterThanOrEqual(0);
          expect(period.reserves).toBeLessThanOrEqual(30);
        }
      }
    }
  });
});

describe("tariff incidence", () => {
  it("reconciles the negotiated prices, customs payment, and importer margin", () => {
    expect(incidence(tariffCases[2])).toEqual({
      buyerPrice: 140, exporterReceipt: 95, importerMargin: 25,
      buyerBurden: 10, exporterBurden: 5, importerBurden: 5,
    });
  });

  it("allocates the full duty to the affected parties in every scenario", () => {
    for (const scenario of tariffCases) {
      const result = incidence(scenario);
      expect(result.buyerBurden + result.exporterBurden + result.importerBurden).toBe(DUTY);
      expect(result.buyerPrice - result.exporterReceipt - result.importerMargin).toBe(DUTY);
    }
  });
});
