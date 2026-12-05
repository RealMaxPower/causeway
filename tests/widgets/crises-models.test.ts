import { expect, it } from "vitest";
import { compute as computeBubble } from "@/components/widgets/bubble-meter/model";
import { compute as computeDebt, DEFAULT_INPUTS } from "@/components/widgets/deleveraging/model";

it("distinguishes funding pressure between two markets with nearby index readings", () => {
  const priceRisk = computeBubble({ valuation: 100, leverage: 20, creditGrowth: 20, acceleration: 90, froth: 90 });
  const fundingRisk = computeBubble({ valuation: 35, leverage: 85, creditGrowth: 85, acceleration: 30, froth: 30 });
  expect(priceRisk).toMatchObject({ score: 56.4, band: "High", creditPressure: false });
  expect(fundingRisk).toMatchObject({ score: 58.2, band: "High", creditPressure: true });
});

it("flags credit pressure at a mixed score and uses a strict threshold", () => {
  const inputs = { valuation: 0, leverage: 60, creditGrowth: 70, acceleration: 0, froth: 0 };
  expect(computeBubble(inputs)).toMatchObject({ band: "Mixed", creditPressure: false });
  expect(computeBubble({ ...inputs, creditGrowth: 72 })).toMatchObject({ band: "Mixed", creditPressure: true });
});

it("shows a higher debt ratio after repayment when income falls proportionately more", () => {
  expect(computeDebt({ ...DEFAULT_INPUTS, repayment: 20, incomeChange: -20 })).toMatchObject({
    debt: 130,
    income: 80,
    debtToIncome: 162.5,
    availableCash: 60,
    realSpendingRoom: 60,
  });
});

it("distinguishes repayment from a write-down at the same final principal", () => {
  const repaid = computeDebt({ ...DEFAULT_INPUTS, repayment: 20, inflation: 10 });
  const writtenDown = computeDebt({ ...DEFAULT_INPUTS, repayment: 0, writeDown: 20, inflation: 10 });
  expect(repaid.debt).toBe(writtenDown.debt);
  expect(repaid.debtToIncome).toBe(writtenDown.debtToIncome);
  expect(repaid.availableCash).toBe(80);
  expect(writtenDown.availableCash).toBe(100);
  expect(writtenDown.realSpendingRoom).toBeCloseTo(90.91, 2);
});
