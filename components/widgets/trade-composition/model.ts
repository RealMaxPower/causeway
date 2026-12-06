export interface Supply {
  fromA: number;
  fromB: number;
  madeAtHome: number;
}

export const BASELINE: Supply = { fromA: 60, fromB: 40, madeAtHome: 50 };

export const SCENARIOS = [
  {
    id: "switch",
    label: "Switch suppliers",
    supply: { fromA: 30, fromB: 70, madeAtHome: 50 },
    reading: "Buyers replace imports from Supplier A with imports from Supplier B. Domestic output and total imports stay at their starting levels.",
  },
  {
    id: "domestic",
    label: "Buy domestically",
    supply: { fromA: 30, fromB: 40, madeAtHome: 80 },
    reading: "Domestic producers fill the gap left by fewer imports. Total use stays steady as more production takes place at home.",
  },
  {
    id: "demand",
    label: "Demand falls",
    supply: { fromA: 42, fromB: 28, madeAtHome: 50 },
    reading: "Buyers use fewer units. Imports fall by the same amount as in Buy domestically, and domestic output stays at its starting level.",
  },
  {
    id: "growth",
    label: "Imports grow",
    supply: { fromA: 66, fromB: 54, madeAtHome: 50 },
    reading: "Imports from Supplier A grow. Its share of imports falls because purchases from Supplier B grow faster.",
  },
] as const;

export function summarizeSupply(supply: Supply) {
  const imports = supply.fromA + supply.fromB;
  return {
    ...supply,
    imports,
    shareFromA: imports === 0 ? null : 100 * supply.fromA / imports,
    usedAtHome: imports + supply.madeAtHome,
  };
}
