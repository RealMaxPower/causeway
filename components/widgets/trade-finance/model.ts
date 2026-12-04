export const ORDER_COST = 100_000;
export const IMPORTER_CASH = 30_000;

const FINANCING_NEEDED = ORDER_COST - IMPORTER_CASH;

export const SCENARIOS = [
  { id: "bank", label: "Bank funds the order", bankLoan: FINANCING_NEEDED, deferred: 0 },
  { id: "withdrawn", label: "Bank withdraws funding", bankLoan: 0, deferred: 0 },
  { id: "supplier", label: "Exporter offers payment terms", bankLoan: 0, deferred: FINANCING_NEEDED },
] as const;

type Scenario = (typeof SCENARIOS)[number];

export function compute(scenario: Scenario) {
  const dueNow = ORDER_COST - scenario.deferred;
  const shortfall = Math.max(0, dueNow - IMPORTER_CASH - scenario.bankLoan);
  const ships = shortfall === 0;

  return {
    shortfall,
    ships,
    exporterReceives: ships ? dueNow : 0,
    owedToBank: ships ? scenario.bankLoan : 0,
    owedToExporter: ships ? scenario.deferred : 0,
  };
}
