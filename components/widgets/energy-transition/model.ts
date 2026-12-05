export const ANNUAL_ENERGY = 1_000;
export const FINANCING_YEARS = 20;
export const OPERATING_COST = 15;

export interface Inputs {
  investment: number;
  financingRate: number;
  fuelCost: number;
  deliveryCost: number;
}

export const DEFAULT_INPUTS: Inputs = {
  investment: 700,
  financingRate: 6,
  fuelCost: 60,
  deliveryCost: 10,
};

export const FIELDS = [
  { key: "investment", label: "Upfront investment", unit: "thousand dollars", min: 300, max: 1_000, step: 25 },
  { key: "financingRate", label: "Annual financing rate", unit: "%", min: 0, max: 12, step: 0.5 },
  { key: "fuelCost", label: "Fuel cost for existing supply", unit: "$/MWh", min: 20, max: 150, step: 5 },
  { key: "deliveryCost", label: "Extra delivery and backup cost", unit: "$/MWh", min: 0, max: 90, step: 5 },
] as const satisfies ReadonlyArray<{ key: keyof Inputs; label: string; unit: string; min: number; max: number; step: number }>;

export const PRESETS = [
  { id: "starting", label: "Starting case", inputs: DEFAULT_INPUTS },
  { id: "fuel", label: "Higher fuel cost", inputs: { ...DEFAULT_INPUTS, fuelCost: 100 } },
  { id: "rates", label: "Higher financing rate", inputs: { ...DEFAULT_INPUTS, financingRate: 10 } },
  { id: "delivery", label: "Higher delivery cost", inputs: { ...DEFAULT_INPUTS, deliveryCost: 70 } },
];

export function compute({ investment, financingRate, fuelCost, deliveryCost }: Inputs) {
  const rate = financingRate / 100;
  // Convert the up-front outlay to an equal payment at the end of each year.
  const paymentFactor = rate === 0 ? 1 / FINANCING_YEARS : rate / (1 - (1 + rate) ** -FINANCING_YEARS);
  const financingPerMWh = investment * 1_000 * paymentFactor / ANNUAL_ENERGY;
  const afterRepayment = OPERATING_COST + deliveryCost;

  return {
    existing: OPERATING_COST + fuelCost,
    financingPerMWh,
    duringRepayment: afterRepayment + financingPerMWh,
    afterRepayment,
  };
}
