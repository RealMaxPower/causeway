/**
 * Compare assumed inflation pressures. Equal weights make the examples
 * comparable without assigning a forecast to the slider values.
 */

export type DriverKey = "demand" | "supply" | "expectations" | "fiscal";

export interface Driver {
  id: DriverKey;
  label: string;
  lo: string;
  hi: string;
  tone: string;
}

export const DRIVERS: Driver[] = [
  { id: "demand", label: "Private spending pressure", lo: "Low", hi: "High", tone: "var(--cw-red)" },
  { id: "supply", label: "Supply cost pressure", lo: "Low", hi: "High", tone: "var(--gold-deep)" },
  { id: "expectations", label: "Expectation pressure", lo: "Stable", hi: "Rising", tone: "var(--cw-green)" },
  { id: "fiscal", label: "Public support for spending", lo: "None", hi: "High", tone: "var(--cw-blue)" },
];

export type Drivers = Record<DriverKey, number>;

export interface Preset extends Drivers {
  name: string;
}

export const DEFAULT_DRIVERS: Drivers = { demand: 20, supply: 20, expectations: 10, fiscal: 0 };

export const PRESETS: Preset[] = [
  { name: "Balanced pressures", ...DEFAULT_DRIVERS },
  { name: "Demand surge", demand: 80, supply: 20, expectations: 20, fiscal: 0 },
  { name: "Supply disruption", demand: 20, supply: 80, expectations: 20, fiscal: 0 },
  { name: "Rising expectations", demand: 20, supply: 80, expectations: 80, fiscal: 0 },
  { name: "Public spending support", demand: 20, supply: 50, expectations: 20, fiscal: 70 },
];

export function classify(drivers: Drivers) {
  const { demand, supply, expectations, fiscal } = drivers;
  const spending = demand + fiscal;
  const xPct = spending + supply === 0 ? 50 : 100 * spending / (spending + supply);
  const yPct = expectations;
  const rising = expectations >= 50;
  const points = {
    demand: demand / 4,
    supply: supply / 4,
    expectations: expectations / 4,
    fiscal: fiscal / 4,
  };
  const score = points.demand + points.supply + points.expectations + points.fiscal;

  let origin: string;
  let interpretation: string;
  let color: string;
  if (spending === supply) {
    origin = "Demand and supply pressures tied";
    interpretation = "The two sides contribute equally in this example. Check spending, capacity and expectations before drawing a policy conclusion.";
    color = "var(--ink-2)";
  } else if (spending > supply) {
    origin = "Demand-led";
    interpretation = rising
      ? "Strong spending and rising expectations can reinforce one another. Weaker demand can take pressure off both, with costs for output and hiring."
      : "When spending grows faster than capacity, firms can raise prices. Slower spending growth can ease that pressure.";
    color = "var(--cw-red)";
  } else {
    origin = "Supply-led";
    interpretation = rising
      ? "A supply disruption can spread into future price and wage decisions. Tighter policy can restrain spending while the supply problem persists."
      : "Higher costs can raise prices while limiting production. Slower spending can lower inflation pressure but leaves the supply constraint in place.";
    color = "var(--gold-deep)";
  }

  const expectationsLabel = rising ? "Rising expectations" : "Stable expectations";
  return { score, xPct, yPct, origin, expectationsLabel, interpretation, color, points };
}
