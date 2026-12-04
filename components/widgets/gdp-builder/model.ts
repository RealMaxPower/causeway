/**
 * GDP, properly (C1).
 *
 * Build GDP from consumption, investment, government purchases, and net
 * exports. Compare it with a total that includes three chosen adjustments.
 * All inputs and adjustments are hypothetical trillions of dollars.
 */

export interface Inputs {
  c: number; // consumption
  i: number; // investment
  g: number; // government purchases of goods and services
  nx: number; // net exports (can be negative)
  household: number; // unpaid household + volunteer production GDP misses (+)
  environment: number; // resource depletion / pollution GDP ignores (−)
  defensive: number; // cleanup spending the comparison excludes (−)
}

export const DEFAULT_INPUTS: Inputs = {
  c: 19.8,
  i: 5.0,
  g: 4.9,
  nx: -0.9,
  household: 6.0,
  environment: 1.5,
  defensive: 1.0,
};

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  inputs: Inputs;
}

export const PRESETS: Preset[] = [
  {
    id: "baseline",
    name: "Illustrative baseline",
    blurb: "Start with four spending inputs. The trade adjustment is negative because imports exceed exports.",
    inputs: DEFAULT_INPUTS,
  },
  {
    id: "disaster",
    name: "Disaster year",
    blurb: "Rebuilding lifts investment and government purchases in this example. Excluding more cleanup spending and assigning a larger environmental cost changes the comparison.",
    inputs: { c: 19.8, i: 6.2, g: 6.0, nx: -0.9, household: 6.0, environment: 2.5, defensive: 3.2 },
  },
  {
    id: "care",
    name: "Value more unpaid work",
    blurb: "Assign a larger value to unpaid work while keeping the GDP inputs fixed. Only the illustrative comparison changes.",
    inputs: { c: 19.8, i: 5.0, g: 4.9, nx: -0.9, household: 11.0, environment: 1.5, defensive: 1.0 },
  },
  {
    id: "dirty-growth",
    name: "Higher environmental cost",
    blurb: "Higher spending raises measured GDP. The separate comparison also subtracts a larger assumed environmental cost.",
    inputs: { c: 20.5, i: 7.5, g: 4.9, nx: -1.2, household: 6.0, environment: 6.5, defensive: 1.5 },
  },
];

export interface Result {
  spending: number;
  headline: number;
  adjusted: number;
  gap: number;
  components: { key: string; label: string; value: number }[];
  adjustments: { key: string; label: string; value: number; sign: 1 | -1 }[];
}

export function compute(inputs: Inputs): Result {
  const spending = inputs.c + inputs.i + inputs.g;
  const headline = spending + inputs.nx;
  const adjusted = headline + inputs.household - inputs.environment - inputs.defensive;
  const gap = adjusted - headline;

  const components = [
    { key: "c", label: "Consumption", value: inputs.c },
    { key: "i", label: "Investment", value: inputs.i },
    { key: "g", label: "Government purchases", value: inputs.g },
  ];
  const adjustments = [
    { key: "household", label: "+ Household & volunteer work", value: inputs.household, sign: 1 as const },
    { key: "environment", label: "− Environmental cost", value: inputs.environment, sign: -1 as const },
    { key: "defensive", label: "− Excluded cleanup spending", value: inputs.defensive, sign: -1 as const },
  ];

  return { spending, headline, adjusted, gap, components, adjustments };
}

export function fmtT(n: number): string {
  return `${n < 0 ? "−" : ""}$${Math.abs(n).toFixed(1)}T`;
}
