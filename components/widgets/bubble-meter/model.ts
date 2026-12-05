export interface Inputs {
  valuation: number;
  leverage: number;
  creditGrowth: number;
  acceleration: number;
  froth: number;
}

export const DEFAULT_INPUTS: Inputs = {
  valuation: 55,
  leverage: 35,
  creditGrowth: 30,
  acceleration: 40,
  froth: 45,
};

export const INDICATORS = [
  { key: "valuation", label: "Valuation relative to history", weight: 14 },
  { key: "leverage", label: "Leverage", weight: 26 },
  { key: "creditGrowth", label: "Credit growth", weight: 24 },
  { key: "acceleration", label: "Price acceleration", weight: 20 },
  { key: "froth", label: "Speculative attention", weight: 16 },
] as const;

interface Preset {
  id: string;
  name: string;
  blurb: string;
  inputs: Inputs;
}

export const PRESETS: Preset[] = [
  {
    id: "dotcom",
    name: "Technology boom",
    blurb: "A stylized case with high valuations and rising prices. Concentrate on what would happen to shareholders if earnings or expectations disappointed.",
    inputs: { valuation: 98, leverage: 35, creditGrowth: 40, acceleration: 88, froth: 95 },
  },
  {
    id: "housing07",
    name: "Mortgage credit boom",
    blurb: "A stylized case with heavy borrowing and rapid credit growth. If collateral loses value, lenders and borrowers can both come under pressure.",
    inputs: { valuation: 78, leverage: 92, creditGrowth: 90, acceleration: 60, froth: 80 },
  },
  {
    id: "crypto21",
    name: "Crypto price surge",
    blurb: "Prices accelerate and speculative interest is high. Look separately at leverage and at how concentrated the lending and collateral are.",
    inputs: { valuation: 85, leverage: 70, creditGrowth: 55, acceleration: 95, froth: 96 },
  },
  {
    id: "expensive",
    name: "High valuation alone",
    blurb: "Buyers are paying high prices relative to past fundamentals. Compare the price risk here with the refinancing risk in the mortgage example.",
    inputs: { valuation: 80, leverage: 20, creditGrowth: 18, acceleration: 25, froth: 22 },
  },
  {
    id: "calm",
    name: "Lower readings",
    blurb: "Most inputs are low in this scenario. The score summarizes the selected evidence, and other risks depend on the market and its borrowers.",
    inputs: { valuation: 40, leverage: 25, creditGrowth: 25, acceleration: 20, froth: 25 },
  },
];

export const CREDIT_THRESHOLD = 65;

function describe(score: number, creditPressure: boolean) {
  if (creditPressure) {
    return "Borrowing and credit growth point to funding pressure. Check who must refinance and what lenders can demand if asset prices fall.";
  }
  if (score >= 55) {
    return "Several readings are elevated. Examine which ones drove the score and how a change in earnings, prices, or financing could affect holders.";
  }
  return "The indicators give a limited signal at these settings. Compare the strongest reading with the other inputs and with evidence outside the exercise.";
}

export function compute(inputs: Inputs) {
  const indicators = INDICATORS
    .map((indicator) => ({ ...indicator, value: inputs[indicator.key] }))
    .sort((a, b) => b.value - a.value);
  const weighted = INDICATORS.reduce((sum, { key, weight }) => sum + inputs[key] * weight, 0);
  const score = Math.round(weighted / 10) / 10;
  const band = score < 30 ? "Low" : score < 55 ? "Mixed" : score < 75 ? "High" : "Very high";
  const creditPressure = (inputs.leverage + inputs.creditGrowth) / 2 > CREDIT_THRESHOLD;
  const tone = score < 30 ? "green" : score < 55 ? "gold" : "red";

  return { score, band, tone, indicators, creditPressure, reading: describe(score, creditPressure) };
}
