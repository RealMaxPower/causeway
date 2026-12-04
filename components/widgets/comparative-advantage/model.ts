/**
 * Comparative advantage (D1).
 *
 * A two-country, two-good Ricardian model. Each country has a labour
 * productivity for chips and for grain. The country that gives up less grain
 * per chip has the comparative advantage in chips; it specialises there, the
 * other in grain. A price strictly between the two opportunity costs
 * expands each country's consumption possibilities.
 *
 * The widget shows each country's PPF (solid) and its post-trade budget line
 * (dashed). The terms-of-trade slider moves the price across the band and
 * makes the boundary cases visible.
 *
 * Pure compute. No DOM.
 */

const L = 100; // workers per country

export interface Inputs {
  homeChips: number; // chips per worker, Home
  homeGrain: number; // grain per worker, Home
  foreignChips: number;
  foreignGrain: number;
  /** Terms-of-trade position within the feasible band, 0..1. */
  split: number;
}

export const DEFAULT_INPUTS: Inputs = {
  homeChips: 8,
  homeGrain: 6,
  foreignChips: 2,
  foreignGrain: 4,
  split: 0.5,
};

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  inputs: Inputs;
}

export const PRESETS: Preset[] = [
  {
    id: "classic",
    name: "Home leads in both goods",
    blurb: "Home makes more of either good per worker. It gives up less grain to make a chip, while Foreign gives up fewer chips to grow grain.",
    inputs: { homeChips: 8, homeGrain: 6, foreignChips: 2, foreignGrain: 4, split: 0.5 },
  },
  {
    id: "symmetric",
    name: "Mirror productivities",
    blurb: "Home makes more chips per worker and Foreign makes more grain. Compare the costs when each country focuses on its cheaper good.",
    inputs: { homeChips: 6, homeGrain: 3, foreignChips: 3, foreignGrain: 6, split: 0.5 },
  },
  {
    id: "none",
    name: "No comparative advantage",
    blurb: "Both countries give up the same amount of grain for a chip. The production and trade lines coincide in this model.",
    inputs: { homeChips: 6, homeGrain: 3, foreignChips: 4, foreignGrain: 2, split: 0.5 },
  },
  {
    id: "lopsided",
    name: "Lopsided terms of trade",
    blurb: "Productivities match the first preset. A low chip price gives Foreign more chips for its grain and leaves Home closer to what it can make alone.",
    inputs: { homeChips: 8, homeGrain: 6, foreignChips: 2, foreignGrain: 4, split: 0.08 },
  },
];

export interface Pt {
  x: number; // chips
  y: number; // grain
}
export interface CountrySide {
  name: string;
  ppf: [Pt, Pt];
  autarky: Pt;
  trade: [Pt, Pt];
  caGood: "chips" | "grain" | null;
  chipCost: number;
  color: "home" | "foreign";
}
export interface Result {
  home: CountrySide;
  foreign: CountrySide;
  bounds: { xMax: number; yMax: number };
  price: number; // grain per chip (terms of trade)
  hasCA: boolean;
  read: { tone: "green" | "gold" | "red"; label: string; verdict: string };
}

export function compute(inputs: Inputs): Result {
  const { homeChips, homeGrain, foreignChips, foreignGrain, split } = inputs;

  const occH = homeGrain / homeChips; // grain given up per chip, Home
  const occF = foreignGrain / foreignChips;
  const homeCAchips = occH < occF;
  const hasCA = Math.abs(occH - occF) > 1e-6;

  const lo = Math.min(occH, occF);
  const hi = Math.max(occH, occF);
  const price = lo + split * (hi - lo);

  const side = (
    name: string,
    aChips: number,
    aGrain: number,
    caChips: boolean,
    color: "home" | "foreign",
  ): CountrySide => {
    const maxC = L * aChips;
    const maxG = L * aGrain;
    const ppf: [Pt, Pt] = [
      { x: maxC, y: 0 },
      { x: 0, y: maxG },
    ];
    const autarky: Pt = { x: maxC / 2, y: maxG / 2 };
    // Specialise in the CA good, then the budget line has slope = world price.
    const trade: [Pt, Pt] = caChips
      ? [
          { x: maxC, y: 0 }, // all chips
          { x: 0, y: maxC * price }, // export every chip for grain
        ]
      : [
          { x: 0, y: maxG }, // all grain
          { x: maxG / price, y: 0 }, // export every grain for chips
        ];
    return { name, ppf, autarky, trade, caGood: hasCA ? (caChips ? "chips" : "grain") : null,
      chipCost: occ(aChips, aGrain), color };
  };

  const home = side("Home", homeChips, homeGrain, homeCAchips, "home");
  const foreign = side("Foreign", foreignChips, foreignGrain, !homeCAchips, "foreign");

  const xMax = Math.max(home.ppf[0].x, foreign.ppf[0].x, home.trade[1].x, foreign.trade[1].x) * 1.05;
  const yMax = Math.max(home.ppf[1].y, foreign.ppf[1].y, home.trade[1].y, foreign.trade[1].y) * 1.05;

  const homeAbsBoth = homeChips > foreignChips && homeGrain > foreignGrain;
  const foreignAbsBoth = foreignChips > homeChips && foreignGrain > homeGrain;
  const chipExporter = homeCAchips ? "Home" : "Foreign";
  const grainExporter = homeCAchips ? "Foreign" : "Home";

  let read: Result["read"];
  if (!hasCA) {
    read = {
      tone: "gold",
      label: "Equal opportunity costs",
      verdict:
        "Both countries give up the same grain per chip. Specialisation leaves the same consumption possibilities in this model.",
    };
  } else if (split === 0 || split === 1) {
    const atOwnCost = split === 0 ? chipExporter : grainExporter;
    read = {
      tone: "gold",
      label: "Price at the edge of the band",
      verdict: `${atOwnCost} trades at its own opportunity cost. Its trade budget matches its production frontier.`,
    };
  } else if (split < 0.2 || split > 0.8) {
    const favored = split > 0.8 ? chipExporter : grainExporter;
    read = {
      tone: "gold",
      label: "Lopsided trade price",
      verdict: `${favored} gets a price farther from its own opportunity cost. Both countries can reach some bundles outside their production frontiers.`,
    };
  } else if (homeAbsBoth || foreignAbsBoth) {
    const winner = homeAbsBoth ? "Home" : "Foreign";
    read = {
      tone: "green",
      label: "Comparative advantage",
      verdict: `${winner} can make more of both goods per worker. The opportunity costs still differ, so this trade price expands both countries’ options.`,
    };
  } else {
    read = {
      tone: "green",
      label: "Room to gain from trade",
      verdict:
        "At this price, each country can trade some of its cheaper good for consumption bundles above its own production frontier.",
    };
  }

  return { home, foreign, bounds: { xMax, yMax }, price, hasCA, read };
}

export function occ(chips: number, grain: number): number {
  return grain / chips;
}
