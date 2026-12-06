/** One-period real return assumptions for the savings exercise. */
export type RegimeKey =
  | "disinflationary-boom"
  | "disinflationary-bust"
  | "inflationary-boom"
  | "stagflation";

export interface Regime {
  key: RegimeKey;
  label: string;
  blurb: string;
  labInputs: { inflation: number; unemployment: number };
}

export const INFLATION_THRESHOLD = 3.3;
export const UNEMPLOYMENT_THRESHOLD = 5;

export const REGIMES: Regime[] = [
  {
    key: "disinflationary-boom",
    label: "Lower inflation, lower unemployment",
    blurb: "In this example, earnings support stock prices and falling yields lift long Treasury prices.",
    labInputs: { inflation: 1.8, unemployment: 4 },
  },
  {
    key: "disinflationary-bust",
    label: "Lower inflation, higher unemployment",
    blurb: "Weaker earnings drag on stocks. Falling long-term yields lift existing Treasury prices enough to offset some of the loss.",
    labInputs: { inflation: 1.8, unemployment: 6.5 },
  },
  {
    key: "inflationary-boom",
    label: "Higher inflation, lower unemployment",
    blurb: "Demand supports earnings and commodity prices in this example. Rising yields weigh on existing long Treasuries.",
    labInputs: { inflation: 5.5, unemployment: 4 },
  },
  {
    key: "stagflation",
    label: "Higher inflation, higher unemployment",
    blurb: "An inflation shock raises yields as earnings weaken. Both stocks and long Treasuries lose purchasing power in this example.",
    labInputs: { inflation: 5.5, unemployment: 6.5 },
  },
];

export function regimeFromLevels({ inflation, unemployment }: Regime["labInputs"]): RegimeKey {
  const higherInflation = inflation >= INFLATION_THRESHOLD;
  const higherUnemployment = unemployment >= UNEMPLOYMENT_THRESHOLD;
  if (higherInflation) return higherUnemployment ? "stagflation" : "inflationary-boom";
  return higherUnemployment ? "disinflationary-bust" : "disinflationary-boom";
}

interface Asset {
  label: string;
  returns: Record<RegimeKey, number>;
}

const STOCKS: Asset = {
  label: "Stocks",
  returns: {
    "disinflationary-boom": 14, "disinflationary-bust": -8, "inflationary-boom": 4, stagflation: -8,
  },
};

const BONDS: Asset = {
  label: "Long Treasury bonds",
  returns: {
    "disinflationary-boom": 6, "disinflationary-bust": 12, "inflationary-boom": -2, stagflation: -10,
  },
};

export const ASSETS: readonly Asset[] = [
  STOCKS,
  BONDS,
  {
    label: "Short-term Treasury bills",
    returns: {
      "disinflationary-boom": 1, "disinflationary-bust": 1, "inflationary-boom": -1, stagflation: -3,
    },
  },
  {
    label: "Treasury inflation-protected securities",
    returns: {
      "disinflationary-boom": 2, "disinflationary-bust": 5, "inflationary-boom": 4, stagflation: 1,
    },
  },
  {
    label: "Gold",
    returns: {
      "disinflationary-boom": -2, "disinflationary-bust": 4, "inflationary-boom": 8, stagflation: 14,
    },
  },
  {
    label: "Broad commodities",
    returns: {
      "disinflationary-boom": -3, "disinflationary-bust": -6, "inflationary-boom": 12, stagflation: 11,
    },
  },
];

export function portfolioReturn(regime: RegimeKey, stockShare: number): number {
  const bondShare = 100 - stockShare;
  return (stockShare * STOCKS.returns[regime] + bondShare * BONDS.returns[regime]) / 100;
}
